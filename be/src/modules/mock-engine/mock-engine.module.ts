import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MockRequestLog } from '../../database/entities/mock-request-log.entity';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { MockScenario } from '../../database/entities/mock-scenario.entity';
import { Project } from '../../database/entities/project.entity';
import { MockRateLimitGuard } from '../../common/guards/mock-rate-limit.guard';
import { AccessModule } from '../access/access.module';
import { AuthModule } from '../auth/auth.module';
import { EventsGateway } from './events.gateway';
import { MockEngineController } from './mock-engine.controller';
import { MockEngineService } from './mock-engine.service';
import { RequestLogService } from './request-log.service';
import { ScenarioService } from './scenario.service';
import { ValidatorService } from './validator.service';

@Module({
  imports: [
    ConfigModule,
    AccessModule,
    AuthModule,
    TypeOrmModule.forFeature([MockRoute, MockScenario, MockRequestLog, Project]),
  ],
  controllers: [MockEngineController],
  providers: [
    MockEngineService,
    ScenarioService,
    ValidatorService,
    RequestLogService,
    EventsGateway,
    MockRateLimitGuard,
  ],
  exports: [MockEngineService, EventsGateway, RequestLogService, ValidatorService],
})
export class MockEngineModule {}
