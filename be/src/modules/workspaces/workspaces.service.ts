import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import { ApiSpec, ApiSpecFormat } from '../../database/entities/api-spec.entity';
import { MockRequestLog } from '../../database/entities/mock-request-log.entity';
import { Project } from '../../database/entities/project.entity';
import { User } from '../../database/entities/user.entity';
import {
  WorkspaceInvite,
  WorkspaceInviteStatus,
} from '../../database/entities/workspace-invite.entity';
import {
  WorkspaceMember,
  WorkspaceRole,
} from '../../database/entities/workspace-member.entity';
import { Workspace } from '../../database/entities/workspace.entity';
import { AcceptInviteDto } from './dto/accept-invite.dto';
import { CreateProjectDto } from './dto/create-project.dto';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto';

const roleRank: Record<WorkspaceRole, number> = {
  [WorkspaceRole.VIEWER]: 1,
  [WorkspaceRole.MEMBER]: 2,
  [WorkspaceRole.ADMIN]: 3,
  [WorkspaceRole.OWNER]: 4,
};

@Injectable()
export class WorkspacesService {
  constructor(
    @InjectRepository(Workspace)
    private readonly workspaces: Repository<Workspace>,
    @InjectRepository(WorkspaceMember)
    private readonly members: Repository<WorkspaceMember>,
    @InjectRepository(WorkspaceInvite)
    private readonly invites: Repository<WorkspaceInvite>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(Project)
    private readonly projects: Repository<Project>,
    @InjectRepository(MockRequestLog)
    private readonly requestLogs: Repository<MockRequestLog>,
    @InjectRepository(ApiSpec)
    private readonly specs: Repository<ApiSpec>,
    private readonly dataSource: DataSource,
  ) {}

  async create(userId: string, dto: CreateWorkspaceDto) {
    const slug = await this.createAvailableSlug(dto.slug ?? dto.name);

    return this.dataSource.transaction(async (manager) => {
      const workspace = await manager.getRepository(Workspace).save(
        manager.getRepository(Workspace).create({
          name: dto.name.trim(),
          slug,
          description: dto.description?.trim() || null,
          settings: dto.settings ?? {},
        }),
      );

      await manager.getRepository(WorkspaceMember).save(
        manager.getRepository(WorkspaceMember).create({
          workspaceId: workspace.id,
          userId,
          role: WorkspaceRole.OWNER,
          lastActiveAt: new Date(),
        }),
      );

      return {
        ...workspace,
        role: WorkspaceRole.OWNER,
      };
    });
  }

  async findAll(userId: string) {
    const memberships = await this.members.find({
      where: { userId },
      relations: { workspace: true },
      order: { updatedAt: 'DESC' },
    });
    const workspaceIds = memberships.map((membership) => membership.workspaceId);
    const projectCounts = workspaceIds.length
      ? await this.projects
          .createQueryBuilder('project')
          .select('project.workspaceId', 'workspaceId')
          .addSelect('COUNT(project.id)', 'count')
          .where('project.workspaceId IN (:...workspaceIds)', { workspaceIds })
          .groupBy('project.workspaceId')
          .getRawMany<{ workspaceId: string; count: string }>()
      : [];
    const projectCountByWorkspace = new Map(
      projectCounts.map((item) => [item.workspaceId, Number(item.count)]),
    );

    return memberships.map((membership) => ({
      ...membership.workspace,
      role: membership.role,
      lastActiveAt: membership.lastActiveAt,
      projectsCount: projectCountByWorkspace.get(membership.workspaceId) ?? 0,
    }));
  }

  async stats(userId: string) {
    const workspaceIds = await this.getUserWorkspaceIds(userId);
    if (!workspaceIds.length) {
      return {
        totalProjects: 0,
        totalRequestsToday: 0,
        recentActivity: [],
      };
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const totalProjects = await this.projects
      .createQueryBuilder('project')
      .where('project.workspaceId IN (:...workspaceIds)', { workspaceIds })
      .getCount();

    const totalRequestsToday = await this.requestLogs
      .createQueryBuilder('log')
      .innerJoin('log.project', 'project')
      .where('project.workspaceId IN (:...workspaceIds)', { workspaceIds })
      .andWhere('log.createdAt >= :todayStart', { todayStart })
      .getCount();

    const recentLogs = await this.requestLogs
      .createQueryBuilder('log')
      .innerJoinAndSelect('log.project', 'project')
      .where('project.workspaceId IN (:...workspaceIds)', { workspaceIds })
      .orderBy('log.createdAt', 'DESC')
      .take(5)
      .getMany();

    return {
      totalProjects,
      totalRequestsToday,
      recentActivity: recentLogs.map((log) =>
        `${log.project.name}: ${log.method} ${log.path} -> ${log.responseStatusCode}`,
      ),
    };
  }

  async findOne(userId: string, workspaceId: string) {
    const membership = await this.requireMembership(userId, workspaceId);
    await this.members.update({ id: membership.id }, { lastActiveAt: new Date() });

    return {
      ...membership.workspace,
      role: membership.role,
    };
  }

  async listProjects(userId: string, workspaceRef: string) {
    const membership = await this.requireMembership(userId, workspaceRef);
    return this.projects.find({
      where: { workspaceId: membership.workspaceId },
      order: { createdAt: 'DESC' },
    });
  }

  async createProject(userId: string, workspaceRef: string, dto: CreateProjectDto) {
    const membership = await this.requireRole(userId, workspaceRef, WorkspaceRole.MEMBER);
    const slug = await this.createAvailableProjectSlug(
      membership.workspaceId,
      dto.slug ?? dto.name,
    );

    return this.dataSource.transaction(async (manager) => {
      const project = await manager.getRepository(Project).save(
        manager.getRepository(Project).create({
        workspaceId: membership.workspaceId,
        name: dto.name.trim(),
        slug,
        description: dto.description?.trim() || null,
        settings: dto.settings ?? {},
      }),
      );

      const document = this.defaultProjectSpec(project);
      await manager.getRepository(ApiSpec).save(
        manager.getRepository(ApiSpec).create({
          projectId: project.id,
          name: project.name,
          version: '1.0.0',
          format: ApiSpecFormat.JSON,
          document,
          contentHash: createHash('sha256').update(JSON.stringify(document)).digest('hex'),
          isActive: true,
          uploadedById: userId,
        }),
      );

      return project;
    });
  }

  async update(userId: string, workspaceId: string, dto: UpdateWorkspaceDto) {
    const membership = await this.requireRole(userId, workspaceId, WorkspaceRole.ADMIN);
    const workspace = membership.workspace;

    if (dto.slug && dto.slug !== workspace.slug) {
      const slug = this.normalizeSlug(dto.slug);
      const existing = await this.workspaces.findOne({ where: { slug } });
      if (existing && existing.id !== workspace.id) {
        throw new ConflictException('Workspace slug is already taken');
      }
      workspace.slug = slug;
    }

    if (dto.name !== undefined) {
      workspace.name = dto.name.trim();
    }
    if (dto.description !== undefined) {
      workspace.description = dto.description?.trim() || null;
    }
    if (dto.settings !== undefined) {
      workspace.settings = dto.settings;
    }

    return this.workspaces.save(workspace);
  }

  async remove(userId: string, workspaceId: string) {
    const membership = await this.requireRole(userId, workspaceId, WorkspaceRole.OWNER);
    await this.workspaces.softRemove(membership.workspace);
    return { success: true };
  }

  async listMembers(userId: string, workspaceId: string) {
    const membership = await this.requireMembership(userId, workspaceId);
    return this.members.find({
      where: { workspaceId: membership.workspaceId },
      relations: { user: true },
      order: { createdAt: 'ASC' },
    });
  }

  async updateMemberRole(
    userId: string,
    workspaceId: string,
    memberId: string,
    dto: UpdateMemberRoleDto,
  ) {
    const membership = await this.requireRole(userId, workspaceId, WorkspaceRole.OWNER);
    const member = await this.findMember(membership.workspaceId, memberId);

    if (member.role === WorkspaceRole.OWNER && dto.role !== WorkspaceRole.OWNER) {
      await this.ensureAnotherOwner(membership.workspaceId, member.id);
    }

    member.role = dto.role;
    return this.members.save(member);
  }

  async removeMember(userId: string, workspaceId: string, memberId: string) {
    const actor = await this.requireMembership(userId, workspaceId);
    const target = await this.findMember(actor.workspaceId, memberId);

    if (actor.id !== target.id && roleRank[actor.role] < roleRank[WorkspaceRole.ADMIN]) {
      throw new ForbiddenException('Insufficient workspace permissions');
    }
    if (target.role === WorkspaceRole.OWNER) {
      await this.ensureAnotherOwner(actor.workspaceId, target.id);
    }
    if (roleRank[actor.role] <= roleRank[target.role] && actor.id !== target.id) {
      throw new ForbiddenException('Cannot remove a member with an equal or higher role');
    }

    await this.members.remove(target);
    return { success: true };
  }

  async createInvite(userId: string, workspaceId: string, dto: InviteMemberDto) {
    const membership = await this.requireRole(userId, workspaceId, WorkspaceRole.ADMIN);
    const resolvedWorkspaceId = membership.workspaceId;
    const email = dto.email.toLowerCase().trim();
    const role = dto.role ?? WorkspaceRole.MEMBER;

    if (role === WorkspaceRole.OWNER) {
      throw new BadRequestException('Owner role cannot be invited directly');
    }

    const existingUser = await this.users.findOne({ where: { email } });
    if (existingUser) {
      const existingMember = await this.members.findOne({
        where: { workspaceId: resolvedWorkspaceId, userId: existingUser.id },
      });
      if (existingMember) {
        throw new ConflictException('User is already a workspace member');
      }
    }

    const token = randomBytes(32).toString('base64url');
    const existingPendingInvite = await this.invites.findOne({
      where: { workspaceId: resolvedWorkspaceId, email, status: WorkspaceInviteStatus.PENDING },
    });
    const invite = existingPendingInvite ?? this.invites.create({
        workspaceId: resolvedWorkspaceId,
        email,
        status: WorkspaceInviteStatus.PENDING,
        invitedById: userId,
      });

    invite.role = role;
    invite.tokenHash = await bcrypt.hash(token, 12);
    invite.invitedById = userId;
    invite.expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    return { ...this.serializeInvite(await this.invites.save(invite)), token };
  }

  async listInvites(userId: string, workspaceId: string) {
    const membership = await this.requireRole(userId, workspaceId, WorkspaceRole.ADMIN);
    const invites = await this.invites.find({
      where: { workspaceId: membership.workspaceId },
      relations: { invitedBy: true },
      order: { createdAt: 'DESC' },
    });

    return invites.map((invite) => this.serializeInvite(invite));
  }

  async revokeInvite(userId: string, workspaceId: string, inviteId: string) {
    const membership = await this.requireRole(userId, workspaceId, WorkspaceRole.ADMIN);
    const invite = await this.invites.findOne({
      where: { id: inviteId, workspaceId: membership.workspaceId },
    });
    if (!invite) {
      throw new NotFoundException('Workspace invite not found');
    }
    invite.status = WorkspaceInviteStatus.REVOKED;
    return this.serializeInvite(await this.invites.save(invite));
  }

  async acceptInvite(userId: string, dto: AcceptInviteDto) {
    const pendingInvites = await this.invites.find({
      where: { status: WorkspaceInviteStatus.PENDING },
      relations: { workspace: true },
      order: { createdAt: 'DESC' },
    });
    const invite = await this.findInviteByToken(pendingInvites, dto.token);

    if (invite.expiresAt <= new Date()) {
      invite.status = WorkspaceInviteStatus.EXPIRED;
      await this.invites.save(invite);
      throw new BadRequestException('Workspace invite has expired');
    }

    const user = await this.users.findOne({ where: { id: userId, isActive: true } });
    if (!user || user.email.toLowerCase() !== invite.email.toLowerCase()) {
      throw new ForbiddenException('Invite does not belong to the current user');
    }

    return this.dataSource.transaction(async (manager) => {
      const memberRepo = manager.getRepository(WorkspaceMember);
      const existingMember = await memberRepo.findOne({
        where: { workspaceId: invite.workspaceId, userId },
      });

      const member = existingMember ?? memberRepo.create({
        workspaceId: invite.workspaceId,
        userId,
        role: invite.role,
        lastActiveAt: new Date(),
      });
      member.role = existingMember ? existingMember.role : invite.role;
      member.lastActiveAt = new Date();
      await memberRepo.save(member);

      invite.status = WorkspaceInviteStatus.ACCEPTED;
      await manager.getRepository(WorkspaceInvite).save(invite);

      return {
        ...invite.workspace,
        role: member.role,
      };
    });
  }

  private async requireRole(
    userId: string,
    workspaceId: string,
    minimumRole: WorkspaceRole,
  ) {
    const membership = await this.requireMembership(userId, workspaceId);
    if (roleRank[membership.role] < roleRank[minimumRole]) {
      throw new ForbiddenException('Insufficient workspace permissions');
    }
    return membership;
  }

  private async requireMembership(userId: string, workspaceId: string) {
    const workspace = await this.findWorkspace(workspaceId);
    const membership = await this.members.findOne({
      where: { userId, workspaceId: workspace.id },
      relations: { workspace: true },
    });
    if (!membership) {
      throw new NotFoundException('Workspace not found');
    }
    return membership;
  }

  private async getUserWorkspaceIds(userId: string) {
    const memberships = await this.members.find({
      where: { userId },
      select: { workspaceId: true },
    });

    return memberships.map((membership) => membership.workspaceId);
  }

  private async findWorkspace(workspaceId: string) {
    const workspaceQuery = this.workspaces
      .createQueryBuilder('workspace')
      .where('workspace.slug = :workspaceId', { workspaceId });

    if (this.isUuid(workspaceId)) {
      workspaceQuery.orWhere('workspace.id = :workspaceId', { workspaceId });
    }

    const workspace = await workspaceQuery.getOne();
    if (!workspace) {
      throw new NotFoundException('Workspace not found');
    }
    return workspace;
  }

  private async findMember(workspaceId: string, memberId: string) {
    const member = await this.members.findOne({
      where: { id: memberId, workspaceId },
      relations: { user: true },
    });
    if (!member) {
      throw new NotFoundException('Workspace member not found');
    }
    return member;
  }

  private async ensureAnotherOwner(workspaceId: string, excludedMemberId: string) {
    const ownerCount = await this.members.count({
      where: { workspaceId, role: WorkspaceRole.OWNER },
    });
    const excludedMember = await this.members.findOne({ where: { id: excludedMemberId } });
    if (ownerCount <= 1 && excludedMember?.role === WorkspaceRole.OWNER) {
      throw new BadRequestException('Workspace must have at least one owner');
    }
  }

  private async createAvailableSlug(source: string) {
    const baseSlug = this.normalizeSlug(source);
    let slug = baseSlug;
    let suffix = 2;

    while (await this.workspaces.findOne({ where: { slug } })) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    return slug;
  }

  private normalizeSlug(source: string) {
    const slug = source
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/-{2,}/g, '-');

    if (slug.length < 2) {
      throw new BadRequestException('Workspace slug must contain at least 2 valid characters');
    }

    return slug.slice(0, 180);
  }

  private isUuid(value: string) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  }

  private async createAvailableProjectSlug(workspaceId: string, source: string) {
    const baseSlug = this.normalizeSlug(source);
    let slug = baseSlug;
    let suffix = 2;

    while (await this.projects.findOne({ where: { workspaceId, slug } })) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    return slug;
  }

  private defaultProjectSpec(project: Project) {
    return {
      openapi: '3.0.0',
      info: {
        title: project.name,
        version: '1.0.0',
      },
      paths: {},
    };
  }

  private serializeInvite(invite: WorkspaceInvite) {
    const { tokenHash: _tokenHash, ...safeInvite } = invite;
    return safeInvite;
  }

  private async findInviteByToken(invites: WorkspaceInvite[], token: string) {
    for (const invite of invites) {
      if (await bcrypt.compare(token, invite.tokenHash)) {
        return invite;
      }
    }
    throw new NotFoundException('Workspace invite not found');
  }
}
