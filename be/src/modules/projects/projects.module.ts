import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiTestCase } from '../../database/entities/ai-test-case.entity';
import { ApiSpec } from '../../database/entities/api-spec.entity';
import { MockRequestLog } from '../../database/entities/mock-request-log.entity';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { AccessModule } from '../access/access.module';
import { MockEngineModule } from '../mock-engine/mock-engine.module';
import { SpecsModule } from '../specs/specs.module';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';

@Module({
  imports: [
    AccessModule,
    MockEngineModule,
    SpecsModule,
    TypeOrmModule.forFeature([ApiSpec, MockRoute, MockRequestLog, AiTestCase]),
  ],
  controllers: [ProjectsController],
  providers: [ProjectsService],
})
export class ProjectsModule {}
