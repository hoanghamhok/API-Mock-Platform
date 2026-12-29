import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiRateLimitGuard } from '../../common/guards/ai-rate-limit.guard';
import { ApiSpec } from '../../database/entities/api-spec.entity';
import { BreakingChangeReport } from '../../database/entities/breaking-change-report.entity';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { AiJobsProcessor } from '../../jobs/processors/ai-jobs.processor';
import { AccessModule } from '../access/access.module';
import { AuthModule } from '../auth/auth.module';
import { AiController } from './ai.controller';
import { AiGateway } from './ai.gateway';
import { ChangeDetectorService } from './change-detector.service';
import { MockDataGeneratorService } from './mock-data-generator.service';
import { OpenAIService } from './openai.service';
import { TestGeneratorService } from './test-generator.service';

@Module({
  imports: [
    AccessModule,
    AuthModule,
    BullModule.registerQueue({
      name: 'ai',
    }),
    TypeOrmModule.forFeature([ApiSpec, MockRoute, BreakingChangeReport]),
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
})
export class AiModule {}
