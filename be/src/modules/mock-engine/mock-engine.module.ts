import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MockRequestLog } from '../../database/entities/mock-request-log.entity';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { MockScenario } from '../../database/entities/mock-scenario.entity';
import { MockRateLimitGuard } from '../../common/guards/mock-rate-limit.guard';
import { EventsGateway } from './events.gateway';
import { MockEngineController } from './mock-engine.controller';
import { MockEngineService } from './mock-engine.service';
import { RequestLogService } from './request-log.service';
import { ScenarioService } from './scenario.service';
import { ValidatorService } from './validator.service';

@Module({
  imports: [ConfigModule, TypeOrmModule.forFeature([MockRoute, MockScenario, MockRequestLog])],
  controllers: [MockEngineController],
  providers: [
    MockEngineService,
    ScenarioService,
    ValidatorService,
    RequestLogService,
    EventsGateway,
    MockRateLimitGuard,
  ],
  exports: [MockEngineService, EventsGateway],
})
export class MockEngineModule {}
