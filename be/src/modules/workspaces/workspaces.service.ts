import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { randomBytes } from 'crypto';
import { DataSource, IsNull, Not, Repository } from 'typeorm';
import { sha256 } from '../../common/hash';
import { findFreeSlug } from '../../common/slug';
import { hasRole } from '../../common/workspace-role';
import { MockRequestLog } from '../../database/entities/mock-request-log.entity';
import { Project } from '../../database/entities/project.entity';
import { User } from '../../database/entities/user.entity';
import {
  WorkspaceInvite,
  WorkspaceInviteStatus,
} from '../../database/entities/workspace-invite.entity';
import { WorkspaceMember, WorkspaceRole } from '../../database/entities/workspace-member.entity';
import { Workspace } from '../../database/entities/workspace.entity';
import { SpecsService } from '../specs/specs.service';
import { AcceptInviteDto } from './dto/accept-invite.dto';
import { CreateProjectDto } from './dto/create-project.dto';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** TypeORM leaves deleted rows out of a join, so a deleted workspace has no id here. */
const NOT_DELETED = { id: Not(IsNull()) };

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
    private readonly specs: SpecsService,
    private readonly dataSource: DataSource,
  ) {}

  async create(userId: string, dto: CreateWorkspaceDto) {
    const slug = await findFreeSlug(dto.slug ?? dto.name, 'workspace', (candidate) =>
      this.isSlugTaken(candidate),
    );

    return this.dataSource.transaction(async (manager) => {
      const workspace = await manager.save(
        manager.create(Workspace, {
          name: dto.name,
          slug,
          description: dto.description || null,
          settings: dto.settings ?? {},
        }),
      );
      await manager.insert(WorkspaceMember, {
        workspaceId: workspace.id,
        userId,
        role: WorkspaceRole.OWNER,
        lastActiveAt: new Date(),
      });

      return { ...workspace, role: WorkspaceRole.OWNER };
    });
  }

  async findAll(userId: string) {
    const memberships = await this.findMemberships(userId);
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
    const memberships = await this.findMemberships(userId);
    const workspaceIds = memberships.map((membership) => membership.workspaceId);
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
      recentActivity: recentLogs.map(
        (log) => `${log.project.name}: ${log.method} ${log.path} -> ${log.responseStatusCode}`,
      ),
    };
  }

  async findOne(userId: string, workspaceRef: string) {
    const membership = await this.requireRole(userId, workspaceRef);
    await this.members.update({ id: membership.id }, { lastActiveAt: new Date() });

    return {
      ...membership.workspace,
      role: membership.role,
    };
  }

  async listProjects(userId: string, workspaceRef: string) {
    const membership = await this.requireRole(userId, workspaceRef);
    return this.projects.find({
      where: { workspaceId: membership.workspaceId },
      order: { createdAt: 'DESC' },
    });
  }

  async createProject(userId: string, workspaceRef: string, dto: CreateProjectDto) {
    const { workspaceId } = await this.requireRole(userId, workspaceRef, WorkspaceRole.MEMBER);
    const slug = await findFreeSlug(dto.slug ?? dto.name, 'project', (candidate) =>
      // The unique constraint also counts deleted projects.
      this.projects.exists({ where: { workspaceId, slug: candidate }, withDeleted: true }),
    );

    const project = await this.projects.save(
      this.projects.create({
        workspaceId,
        name: dto.name,
        slug,
        description: dto.description || null,
        settings: dto.settings ?? {},
      }),
    );
    await this.specs.activateEmpty(project, userId);
    return project;
  }

  async update(userId: string, workspaceRef: string, dto: UpdateWorkspaceDto) {
    const { workspace } = await this.requireRole(userId, workspaceRef, WorkspaceRole.ADMIN);

    if (dto.slug && dto.slug !== workspace.slug) {
      if (await this.isSlugTaken(dto.slug)) {
        throw new ConflictException('Workspace slug is already taken');
      }
      workspace.slug = dto.slug;
    }
    workspace.name = dto.name ?? workspace.name;
    workspace.settings = dto.settings ?? workspace.settings;
    if (dto.description !== undefined) {
      workspace.description = dto.description || null;
    }

    return this.workspaces.save(workspace);
  }

  async remove(userId: string, workspaceRef: string) {
    const { workspaceId } = await this.requireRole(userId, workspaceRef, WorkspaceRole.OWNER);
    await this.dataSource.transaction(async (manager) => {
      // Deleting the projects too is what makes their mock endpoints stop answering.
      await manager.softDelete(Project, { workspaceId });
      await manager.softDelete(Workspace, { id: workspaceId });
    });
    return { success: true };
  }

  async listMembers(userId: string, workspaceRef: string) {
    const { workspaceId } = await this.requireRole(userId, workspaceRef);
    const members = await this.members.find({
      where: { workspaceId },
      relations: { user: true },
      order: { createdAt: 'ASC' },
    });
    return members.map((member) => this.serializeMember(member));
  }

  async updateMemberRole(
    userId: string,
    workspaceRef: string,
    memberId: string,
    dto: UpdateMemberRoleDto,
  ) {
    const { workspaceId } = await this.requireRole(userId, workspaceRef, WorkspaceRole.OWNER);
    const member = await this.findMember(workspaceId, memberId);

    if (member.role === WorkspaceRole.OWNER && dto.role !== WorkspaceRole.OWNER) {
      await this.ensureAnotherOwner(member);
    }

    member.role = dto.role;
    return this.serializeMember(await this.members.save(member));
  }

  async removeMember(userId: string, workspaceRef: string, memberId: string) {
    const actor = await this.requireRole(userId, workspaceRef);
    const target = await this.findMember(actor.workspaceId, memberId);

    // Everybody may leave. Removing someone else takes an admin who outranks them.
    if (actor.id !== target.id) {
      if (!hasRole(actor.role, WorkspaceRole.ADMIN)) {
        throw new ForbiddenException('Insufficient workspace permissions');
      }
      if (hasRole(target.role, actor.role)) {
        throw new ForbiddenException('Cannot remove a member with an equal or higher role');
      }
    }
    if (target.role === WorkspaceRole.OWNER) {
      await this.ensureAnotherOwner(target);
    }

    await this.members.remove(target);
    return { success: true };
  }

  async createInvite(userId: string, workspaceRef: string, dto: InviteMemberDto) {
    const { workspaceId } = await this.requireRole(userId, workspaceRef, WorkspaceRole.ADMIN);
    const { email, role = WorkspaceRole.MEMBER } = dto;

    if (role === WorkspaceRole.OWNER) {
      throw new BadRequestException('Owner role cannot be invited directly');
    }
    if (await this.members.existsBy({ workspaceId, user: { email } })) {
      throw new ConflictException('User is already a workspace member');
    }

    // Inviting the same address again replaces the earlier link.
    const invite =
      (await this.invites.findOneBy({
        workspaceId,
        email,
        status: WorkspaceInviteStatus.PENDING,
      })) ?? this.invites.create({ workspaceId, email, status: WorkspaceInviteStatus.PENDING });

    const token = randomBytes(32).toString('base64url');
    invite.role = role;
    invite.tokenHash = sha256(token);
    invite.invitedById = userId;
    invite.expiresAt = new Date(Date.now() + INVITE_TTL_MS);

    return { ...this.serializeInvite(await this.invites.save(invite)), token };
  }

  async listInvites(userId: string, workspaceRef: string) {
    const { workspaceId } = await this.requireRole(userId, workspaceRef, WorkspaceRole.ADMIN);
    const invites = await this.invites.find({
      where: { workspaceId },
      relations: { invitedBy: true },
      order: { createdAt: 'DESC' },
    });

    return invites.map((invite) => ({
      ...this.serializeInvite(invite),
      invitedBy: this.serializeUser(invite.invitedBy),
    }));
  }

  async revokeInvite(userId: string, workspaceRef: string, inviteId: string) {
    const { workspaceId } = await this.requireRole(userId, workspaceRef, WorkspaceRole.ADMIN);
    const invite = await this.invites.findOneBy({
      id: inviteId,
      workspaceId,
      status: WorkspaceInviteStatus.PENDING,
    });
    if (!invite) {
      throw new NotFoundException('Workspace invite not found');
    }
    invite.status = WorkspaceInviteStatus.REVOKED;
    return this.serializeInvite(await this.invites.save(invite));
  }

  async acceptInvite(userId: string, dto: AcceptInviteDto) {
    const invite = await this.invites.findOne({
      where: {
        tokenHash: sha256(dto.token),
        status: WorkspaceInviteStatus.PENDING,
        workspace: NOT_DELETED,
      },
      relations: { workspace: true },
    });
    if (!invite) {
      throw new NotFoundException('Workspace invite not found');
    }

    if (invite.expiresAt <= new Date()) {
      await this.invites.update({ id: invite.id }, { status: WorkspaceInviteStatus.EXPIRED });
      throw new BadRequestException('Workspace invite has expired');
    }
    if (!(await this.users.existsBy({ id: userId, email: invite.email, isActive: true }))) {
      throw new ForbiddenException('Invite does not belong to the current user');
    }

    return this.dataSource.transaction(async (manager) => {
      const { workspace, workspaceId } = invite;
      const member =
        (await manager.findOneBy(WorkspaceMember, { workspaceId, userId })) ??
        manager.create(WorkspaceMember, { workspaceId, userId, role: invite.role });
      member.lastActiveAt = new Date();

      await manager.save(member);
      await manager.update(
        WorkspaceInvite,
        { id: invite.id },
        { status: WorkspaceInviteStatus.ACCEPTED },
      );
      return { ...workspace, role: member.role };
    });
  }

  /** `workspaceRef` is the id or the slug. Members of other workspaces get the same 404. */
  private async requireRole(
    userId: string,
    workspaceRef: string,
    minimumRole: WorkspaceRole = WorkspaceRole.VIEWER,
  ) {
    const membership = await this.members.findOne({
      where: {
        userId,
        workspace: isUUID(workspaceRef) ? { id: workspaceRef } : { slug: workspaceRef },
      },
      relations: { workspace: true },
    });
    if (!membership) {
      throw new NotFoundException('Workspace not found');
    }
    if (!hasRole(membership.role, minimumRole)) {
      throw new ForbiddenException('Insufficient workspace permissions');
    }
    return membership;
  }

  private findMemberships(userId: string) {
    return this.members.find({
      where: { userId, workspace: NOT_DELETED },
      relations: { workspace: true },
      order: { updatedAt: 'DESC' },
    });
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

  private async ensureAnotherOwner({ id, workspaceId }: WorkspaceMember) {
    const hasAnotherOwner = await this.members.existsBy({
      workspaceId,
      role: WorkspaceRole.OWNER,
      id: Not(id),
    });
    if (!hasAnotherOwner) {
      throw new BadRequestException('Workspace must have at least one owner');
    }
  }

  /** The unique index also counts deleted workspaces. */
  private isSlugTaken(slug: string) {
    return this.workspaces.exists({ where: { slug }, withDeleted: true });
  }

  private serializeMember(member: WorkspaceMember) {
    return { ...member, user: this.serializeUser(member.user) };
  }

  private serializeInvite({ tokenHash: _tokenHash, ...invite }: WorkspaceInvite) {
    return invite;
  }

  private serializeUser({ id, name, email, avatarUrl }: User) {
    return { id, name, email, avatarUrl };
  }
}
