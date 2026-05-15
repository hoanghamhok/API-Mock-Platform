import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiTestCase } from '../../database/entities/ai-test-case.entity';
import { ApiSpec } from '../../database/entities/api-spec.entity';
import { MockRequestLog } from '../../database/entities/mock-request-log.entity';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { Project } from '../../database/entities/project.entity';
import { WorkspaceMember } from '../../database/entities/workspace-member.entity';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Project,
      WorkspaceMember,
      ApiSpec,
      MockRoute,
      MockRequestLog,
      AiTestCase,
    ]),
  ],
  controllers: [ProjectsController],
  providers: [ProjectsService],
  exports: [ProjectsService],
})
export class ProjectsModule {}
