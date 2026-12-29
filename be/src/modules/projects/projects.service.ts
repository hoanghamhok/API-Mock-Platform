import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { sampleFromSchema } from '../../common/openapi/sample';
import { AiTestCase } from '../../database/entities/ai-test-case.entity';
import { ApiSpec } from '../../database/entities/api-spec.entity';
import { MockRequestLog } from '../../database/entities/mock-request-log.entity';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { WorkspaceRole } from '../../database/entities/workspace-member.entity';
import { ProjectAccessService } from '../access/project-access.service';
import { RequestLogService } from '../mock-engine/request-log.service';
import { SpecsService } from '../specs/specs.service';
import { LogFiltersDto } from './dto/log-filters.dto';
import { UpdateProjectSpecDto } from './dto/update-project-spec.dto';

const HOUR_MS = 60 * 60 * 1000;

@Injectable()
export class ProjectsService {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly specsService: SpecsService,
    private readonly requestLogService: RequestLogService,
    @InjectRepository(ApiSpec)
    private readonly specs: Repository<ApiSpec>,
    @InjectRepository(MockRoute)
    private readonly routes: Repository<MockRoute>,
    @InjectRepository(MockRequestLog)
    private readonly requestLogs: Repository<MockRequestLog>,
    @InjectRepository(AiTestCase)
    private readonly testCases: Repository<AiTestCase>,
  ) {}

  async findOne(userId: string, projectId: string) {
    const { project, membership } = await this.access.requireRole(userId, projectId);
    return {
      ...project,
      role: membership.role,
    };
  }

  async activeSpec(userId: string, projectId: string) {
    const { project } = await this.access.requireRole(userId, projectId);
    const spec = await this.specs.findOne({
      where: { projectId, isActive: true },
      order: { createdAt: 'DESC' },
    });
    return spec ?? this.specsService.activateEmpty(project, userId);
  }

  async updateSpec(userId: string, projectId: string, dto: UpdateProjectSpecDto) {
    await this.access.requireRole(userId, projectId, WorkspaceRole.MEMBER);
    return this.specsService.activate({
      projectId,
      userId,
      document: dto.document,
      format: dto.format,
    });
  }

  async endpoints(userId: string, projectId: string) {
    await this.access.requireRole(userId, projectId);
    const routes = await this.routes.find({
      where: { projectId },
      relations: { scenarios: true },
      order: { path: 'ASC', method: 'ASC', scenarios: { statusCode: 'ASC', name: 'ASC' } },
    });
    return routes.map(({ requestSchema, ...route }) => ({
      ...route,
      requestExample: requestSchema && sampleFromSchema(requestSchema, requestSchema, 'request'),
    }));
  }

  async testCasesForProject(userId: string, projectId: string) {
    await this.access.requireRole(userId, projectId);
    return this.testCases.find({
      where: { spec: { projectId } },
      order: { createdAt: 'DESC' },
    });
  }

  async logs(userId: string, projectId: string, filters: LogFiltersDto) {
    await this.access.requireRole(userId, projectId);
    await this.requestLogService.flush();
    const query = this.requestLogs
      .createQueryBuilder('log')
      .where('log.projectId = :projectId', { projectId })
      .orderBy('log.createdAt', 'DESC')
      .take(500);

    if (filters.endpoint) {
      // "%" and "_" are wildcards in ILIKE, and "_" is common in paths.
      const endpoint = filters.endpoint.replace(/[\\%_]/g, '\\$&');
      query.andWhere('log.path ILIKE :endpoint', { endpoint: `%${endpoint}%` });
    }
    if (filters.method) {
      query.andWhere('log.method = :method', { method: filters.method });
    }
    if (filters.status) {
      query.andWhere('CAST(log.responseStatusCode AS TEXT) LIKE :status', {
        status: `${filters.status}%`,
      });
    }

    return query.getMany();
  }

  /** The last 24 hours. Postgres does the counting, so the number of logs does not matter. */
  async analytics(userId: string, projectId: string) {
    await this.access.requireRole(userId, projectId);
    await this.requestLogService.flush();
    const currentHour = Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
    const hours = Array.from({ length: 24 }, (_, index) => currentHour - (23 - index) * HOUR_MS);

    const recentLogs = () =>
      this.requestLogs
        .createQueryBuilder('log')
        .where('log.projectId = :projectId', { projectId })
        .andWhere('log.createdAt >= :since', { since: new Date(hours[0]) });

    const [endpoints, statuses, perHour] = await Promise.all([
      recentLogs()
        .leftJoin('log.route', 'route')
        // Calls to /pets/1 and /pets/2 belong to the same endpoint, /pets/{petId}.
        .select("CONCAT(log.method, ' ', COALESCE(route.path, log.path))", 'endpoint')
        .addSelect('COUNT(*)::int', 'requests')
        .addSelect('ROUND(AVG(log.durationMs))::int', 'avgResponseTime')
        .groupBy('1')
        .orderBy('2', 'DESC')
        .limit(100)
        .getRawMany<{ endpoint: string; requests: number; avgResponseTime: number }>(),
      recentLogs()
        .select('CAST(log.responseStatusCode AS TEXT)', 'status')
        .addSelect('COUNT(*)::int', 'count')
        .groupBy('1')
        .orderBy('1')
        .getRawMany<{ status: string; count: number }>(),
      recentLogs()
        .select("DATE_TRUNC('hour', log.createdAt, 'UTC')", 'time')
        .addSelect('COUNT(*)::int', 'count')
        .groupBy('1')
        .getRawMany<{ time: Date; count: number }>(),
    ]);
    const countByHour = new Map(perHour.map(({ time, count }) => [time.getTime(), count]));

    return {
      requestsByEndpoint: endpoints.map(({ endpoint, requests }) => ({
        endpoint,
        count: requests,
      })),
      requestsOverTime: hours.map((hour) => ({
        time: new Date(hour).toISOString(),
        count: countByHour.get(hour) ?? 0,
      })),
      statusDistribution: statuses,
      slowestEndpoints: [...endpoints]
        .sort((a, b) => b.avgResponseTime - a.avgResponseTime)
        .slice(0, 10),
    };
  }
}
