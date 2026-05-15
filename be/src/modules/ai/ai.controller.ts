import { InjectQueue } from '@nestjs/bull';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bull';
import { Repository } from 'typeorm';
import { AiRateLimitGuard } from '../../common/guards/ai-rate-limit.guard';
import { ApiSpec } from '../../database/entities/api-spec.entity';
import { ChangeDetectorService } from './change-detector.service';
import { DetectChangesDto } from './dto/detect-changes.dto';
import { GenerateDataDto } from './dto/generate-data.dto';
import { MockDataGeneratorService } from './mock-data-generator.service';

@ApiTags('ai')
@Controller('ai')
@UseGuards(AiRateLimitGuard)
export class AiController {
  constructor(
    @InjectQueue('ai')
    private readonly aiQueue: Queue,
    @InjectRepository(ApiSpec)
    private readonly specs: Repository<ApiSpec>,
    private readonly changeDetector: ChangeDetectorService,
    private readonly mockDataGenerator: MockDataGeneratorService,
  ) {}

  @Post('generate-tests/:endpointId')
  @ApiOkResponse({ description: 'Test generation job queued' })
  async generateTests(@Param('endpointId') endpointId: string) {
    const job = await this.aiQueue.add('generate-test-cases', { endpointId }, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: false,
      removeOnFail: false,
    });

    return { jobId: String(job.id), status: 'queued' };
  }

  @Get('job-status/:jobId')
  @ApiOkResponse({ description: 'AI job status' })
  async getJobStatus(@Param('jobId') jobId: string) {
    const job = await this.aiQueue.getJob(jobId);
    if (!job) {
      throw new NotFoundException(`Job ${jobId} not found`);
    }

    return {
      jobId: String(job.id),
      name: job.name,
      status: await job.getState(),
      progress: job.progress(),
      result: job.returnvalue,
      failedReason: job.failedReason,
      attemptsMade: job.attemptsMade,
      createdAt: new Date(job.timestamp).toISOString(),
      processedAt: job.processedOn ? new Date(job.processedOn).toISOString() : null,
      finishedAt: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
    };
  }

  @Post('detect-changes/:projectId')
  @ApiOkResponse({ description: 'Specs compared and change report returned' })
  async detectChanges(
    @Param('projectId') projectId: string,
    @Body() dto: DetectChangesDto,
  ) {
    const [oldSpec, newSpec] = await this.resolveSpecs(projectId, dto);
    const report = await this.changeDetector.detectAndSave(oldSpec, newSpec);

    return {
      reportId: report.id,
      severity: report.severity,
      summary: report.summary,
      changes: report.changes,
    };
  }

  @Post('generate-data')
  @ApiOkResponse({ description: 'Mock data generated from JSON Schema' })
  async generateData(@Body() dto: GenerateDataDto) {
    return {
      data: await this.mockDataGenerator.generateFromSchema(dto.schema),
    };
  }

  private async resolveSpecs(projectId: string, dto: DetectChangesDto) {
    if (dto.oldSpecId || dto.newSpecId) {
      if (!dto.oldSpecId || !dto.newSpecId) {
        throw new BadRequestException('Both oldSpecId and newSpecId are required when comparing explicit specs');
      }

      const specs = await this.specs.findBy([
        { id: dto.oldSpecId, projectId },
        { id: dto.newSpecId, projectId },
      ]);
      const oldSpec = specs.find((spec) => spec.id === dto.oldSpecId);
      const newSpec = specs.find((spec) => spec.id === dto.newSpecId);

      if (!oldSpec || !newSpec) {
        throw new NotFoundException('One or both specs were not found in this project');
      }

      return [oldSpec, newSpec] as const;
    }

    const latestSpecs = await this.specs.find({
      where: { projectId },
      order: { createdAt: 'DESC' },
      take: 2,
    });

    if (latestSpecs.length < 2) {
      throw new BadRequestException('At least two specs are required to detect changes');
    }

    return [latestSpecs[1], latestSpecs[0]] as const;
  }
}
