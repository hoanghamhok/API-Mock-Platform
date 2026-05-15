import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiJobsProcessor } from '../../jobs/processors/ai-jobs.processor';
import { AiRateLimitGuard } from '../../common/guards/ai-rate-limit.guard';
import { AiTestCase } from '../../database/entities/ai-test-case.entity';
import { ApiSpec } from '../../database/entities/api-spec.entity';
import { BreakingChangeReport } from '../../database/entities/breaking-change-report.entity';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { AiController } from './ai.controller';
import { AiGateway } from './ai.gateway';
import { ChangeDetectorService } from './change-detector.service';
import { MockDataGeneratorService } from './mock-data-generator.service';
import { OpenAIService } from './openai.service';
import { TestGeneratorService } from './test-generator.service';

@Module({
  imports: [
    ConfigModule,
    BullModule.registerQueue({
      name: 'ai',
    }),
    TypeOrmModule.forFeature([ApiSpec, MockRoute, AiTestCase, BreakingChangeReport]),
  ],
  controllers: [AiController],
  providers: [
    OpenAIService,
    TestGeneratorService,
    ChangeDetectorService,
    MockDataGeneratorService,
    AiGateway,
    AiJobsProcessor,
    AiRateLimitGuard,
  ],
  exports: [
    OpenAIService,
    TestGeneratorService,
    ChangeDetectorService,
    MockDataGeneratorService,
  ],
})
export class AiModule {}
