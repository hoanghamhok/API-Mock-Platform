import { Process, Processor } from '@nestjs/bull';
import { Job } from 'bull';
import { GenerateTestCasesJob } from '../../modules/ai/ai.types';
import { TestGeneratorService } from '../../modules/ai/test-generator.service';

@Processor('ai')
export class AiJobsProcessor {
  constructor(private readonly testGenerator: TestGeneratorService) {}

  @Process('generate-test-cases')
  async generateTestCases(job: Job<GenerateTestCasesJob>) {
    await job.progress(10);
    const testCases = await this.testGenerator.generateTestCases(
      job.data.endpointId,
      job.data.requestedById,
    );
    await job.progress(100);

    return {
      jobId: job.id,
      type: 'generate-test-cases',
      endpointId: job.data.endpointId,
      testCases,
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
