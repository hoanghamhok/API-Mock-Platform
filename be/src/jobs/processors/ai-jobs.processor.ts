import { Process, Processor } from '@nestjs/bull';
import { Job } from 'bull';

@Processor('ai')
export class AiJobsProcessor {
  @Process('generate-test-cases')
  async generateTestCases(job: Job<Record<string, unknown>>) {
    return {
      jobId: job.id,
      type: 'generate-test-cases',
      input: job.data,
      processedAt: new Date().toISOString(),
    };
  }

  @Process('detect-breaking-changes')
  async detectBreakingChanges(job: Job<Record<string, unknown>>) {
    return {
      jobId: job.id,
      type: 'detect-breaking-changes',
      input: job.data,
      processedAt: new Date().toISOString(),
    };
  }
}
