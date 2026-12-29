import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Project } from '../../database/entities/project.entity';
import { WorkspaceMember } from '../../database/entities/workspace-member.entity';
import { ProjectAccessService } from './project-access.service';

@Module({
  imports: [TypeOrmModule.forFeature([Project, WorkspaceMember])],
  providers: [ProjectAccessService],
  exports: [ProjectAccessService],
})
export class AccessModule {}
