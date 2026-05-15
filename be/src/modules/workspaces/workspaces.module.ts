import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiSpec } from '../../database/entities/api-spec.entity';
import { MockRequestLog } from '../../database/entities/mock-request-log.entity';
import { Project } from '../../database/entities/project.entity';
import { WorkspaceInvite } from '../../database/entities/workspace-invite.entity';
import { WorkspaceMember } from '../../database/entities/workspace-member.entity';
import { Workspace } from '../../database/entities/workspace.entity';
import { User } from '../../database/entities/user.entity';
import { WorkspacesController } from './workspaces.controller';
import { WorkspacesService } from './workspaces.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Workspace,
      WorkspaceMember,
      WorkspaceInvite,
      User,
      Project,
      MockRequestLog,
      ApiSpec,
    ]),
  ],
  controllers: [WorkspacesController],
  providers: [WorkspacesService],
  exports: [WorkspacesService],
})
export class WorkspacesModule {}
