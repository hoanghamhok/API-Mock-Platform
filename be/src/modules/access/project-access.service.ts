import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { Repository } from 'typeorm';
import { hasRole } from '../../common/workspace-role';
import { Project } from '../../database/entities/project.entity';
import { WorkspaceMember, WorkspaceRole } from '../../database/entities/workspace-member.entity';

@Injectable()
export class ProjectAccessService {
  constructor(
    @InjectRepository(Project)
    private readonly projects: Repository<Project>,
    @InjectRepository(WorkspaceMember)
    private readonly members: Repository<WorkspaceMember>,
  ) {}

  /**
   * The one place that decides who may touch a project. HTTP routes, AI jobs and WebSocket
   * rooms all call it, so a new feature cannot forget part of the check.
   */
  async requireRole(
    userId: string,
    projectId: unknown,
    minimumRole: WorkspaceRole = WorkspaceRole.VIEWER,
  ) {
    const project = isUUID(projectId)
      ? await this.projects.findOne({ where: { id: projectId as string } })
      : null;
    const membership =
      project &&
      (await this.members.findOne({ where: { userId, workspaceId: project.workspaceId } }));

    // "Does not exist" and "is not yours" get the same answer, so ids cannot be probed.
    if (!project || !membership) {
      throw new NotFoundException('Project not found');
    }
    if (!hasRole(membership.role, minimumRole)) {
      throw new ForbiddenException('Insufficient project permissions');
    }

    return { project, membership };
  }
}
