import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiTestCase } from '../../database/entities/ai-test-case.entity';
import { ApiSpec } from '../../database/entities/api-spec.entity';
import { BreakingChangeReport } from '../../database/entities/breaking-change-report.entity';
import { AiService } from './ai.service';

@Module({
  imports: [ConfigModule, TypeOrmModule.forFeature([ApiSpec, AiTestCase, BreakingChangeReport])],
  providers: [AiService],
  exports: [AiService],
})
export class AiModule {}
