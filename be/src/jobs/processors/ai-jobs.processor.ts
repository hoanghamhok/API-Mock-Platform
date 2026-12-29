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
    const testCases = await this.testGenerator.generateTestCases(job.data);
    await job.progress(100);

    return {
      endpointId: job.data.endpointId,
      count: testCases.length,
      model: testCases[0]?.model,
    };
  }
}
