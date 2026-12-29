import { InjectQueue } from '@nestjs/bull';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bull';
import { Repository } from 'typeorm';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AiRateLimitGuard } from '../../common/guards/ai-rate-limit.guard';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-request.interface';
import { ApiSpec } from '../../database/entities/api-spec.entity';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { WorkspaceRole } from '../../database/entities/workspace-member.entity';
import { ProjectAccessService } from '../access/project-access.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { GenerateTestCasesJob } from './ai.types';
import { ChangeDetectorService } from './change-detector.service';
import { DetectChangesDto } from './dto/detect-changes.dto';
import { GenerateDataDto } from './dto/generate-data.dto';
import { MockDataGeneratorService } from './mock-data-generator.service';

/** Finished jobs stay for a day so their status can be read, and never fill up Redis. */
const KEEP_JOBS = { age: 24 * 60 * 60, count: 1_000 };

@ApiTags('ai')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('ai')
export class AiController {
  constructor(
    @InjectQueue('ai')
    private readonly aiQueue: Queue<GenerateTestCasesJob>,
    @InjectRepository(ApiSpec)
    private readonly specs: Repository<ApiSpec>,
    @InjectRepository(MockRoute)
    private readonly routes: Repository<MockRoute>,
    private readonly access: ProjectAccessService,
    private readonly changeDetector: ChangeDetectorService,
    private readonly mockDataGenerator: MockDataGeneratorService,
  ) {}

  @Post('generate-tests/:endpointId')
  @UseGuards(AiRateLimitGuard)
  @ApiOkResponse({ description: 'Test generation job queued' })
  async generateTests(
    @CurrentUser() user: AuthenticatedUser,
    @Param('endpointId', ParseUUIDPipe) endpointId: string,
  ) {
    const endpoint = await this.routes.findOneBy({ id: endpointId });
    const { project } = await this.access.requireRole(
      user.sub,
      endpoint?.projectId,
      WorkspaceRole.MEMBER,
    );

    const job = await this.aiQueue.add(
      'generate-test-cases',
      { endpointId, projectId: project.id, requestedById: user.sub },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: KEEP_JOBS,
        removeOnFail: KEEP_JOBS,
      },
    );

    return { jobId: String(job.id), status: 'queued' };
  }

  // Not rate limited like the others: the page keeps asking while it waits.
  @Get('job-status/:jobId')
  @ApiOkResponse({ description: 'AI job status' })
  async getJobStatus(@CurrentUser() user: AuthenticatedUser, @Param('jobId') jobId: string) {
    const job = await this.aiQueue.getJob(jobId);
    if (!job) {
      throw new NotFoundException('Job not found');
    }
    await this.access.requireRole(user.sub, job.data.projectId);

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
  @UseGuards(AiRateLimitGuard)
  @ApiOkResponse({ description: 'Specs compared and change report returned' })
  async detectChanges(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @Body() dto: DetectChangesDto,
  ) {
    await this.access.requireRole(user.sub, projectId, WorkspaceRole.MEMBER);
    const [oldSpec, newSpec] = await this.resolveSpecs(projectId, dto);
    const report = await this.changeDetector.detectAndSave(oldSpec, newSpec, user.sub);

    return {
      reportId: report.id,
      severity: report.severity,
      summary: report.summary,
      changes: report.changes,
    };
  }

  @Post('generate-data')
  @UseGuards(AiRateLimitGuard)
  @ApiOkResponse({ description: 'Mock data generated from JSON Schema' })
  async generateData(@Body() dto: GenerateDataDto) {
    return {
      data: await this.mockDataGenerator.generateFromSchema(dto.schema),
    };
  }

  private async resolveSpecs(projectId: string, dto: DetectChangesDto) {
    if (dto.oldSpecId || dto.newSpecId) {
      if (!dto.oldSpecId || !dto.newSpecId) {
        throw new BadRequestException(
          'Both oldSpecId and newSpecId are required when comparing explicit specs',
        );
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
