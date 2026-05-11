import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';
import { AiJobsProcessor } from './processors/ai-jobs.processor';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'ai',
    }),
  ],
  providers: [AiJobsProcessor],
})
export class JobsModule {}
