import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { Repository } from 'typeorm';
import { AiTestCase } from '../../database/entities/ai-test-case.entity';
import { ApiSpec, ApiSpecFormat } from '../../database/entities/api-spec.entity';
import { HttpMethod } from '../../database/entities/http-method.enum';
import { MockRequestLog } from '../../database/entities/mock-request-log.entity';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { Project } from '../../database/entities/project.entity';
import {
  WorkspaceMember,
  WorkspaceRole,
} from '../../database/entities/workspace-member.entity';
import { UpdateProjectSpecDto } from './dto/update-project-spec.dto';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project)
    private readonly projects: Repository<Project>,
    @InjectRepository(WorkspaceMember)
    private readonly members: Repository<WorkspaceMember>,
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
    const { project, membership } = await this.requireProjectMembership(userId, projectId);
    return {
      ...project,
      role: membership.role,
    };
  }

  async activeSpec(userId: string, projectId: string) {
    const { project } = await this.requireProjectMembership(userId, projectId);
    const spec = await this.specs.findOne({
      where: { projectId, isActive: true },
      order: { createdAt: 'DESC' },
    });

    if (spec) {
      return spec;
    }

    const document = this.defaultProjectSpec(project);
    return this.specs.save(
      this.specs.create({
        projectId,
        name: project.name,
        version: '1.0.0',
        format: ApiSpecFormat.JSON,
        document,
        contentHash: createHash('sha256').update(JSON.stringify(document)).digest('hex'),
        isActive: true,
        uploadedById: null,
      }),
    );
  }

  async updateSpec(userId: string, projectId: string, dto: UpdateProjectSpecDto) {
    await this.requireProjectMembership(userId, projectId, WorkspaceRole.MEMBER);
    const documentHash = createHash('sha256')
      .update(JSON.stringify(dto.document))
      .digest('hex');

    await this.specs.update({ projectId, isActive: true }, { isActive: false });
    const spec = await this.specs.save(
      this.specs.create({
        projectId,
        name: this.specName(dto.document),
        version: this.specVersion(dto.document),
        format: dto.format,
        document: dto.document,
        contentHash: documentHash,
        isActive: true,
        uploadedById: userId,
      }),
    );

    await this.replaceRoutesFromSpec(projectId, spec);
    return spec;
  }

  async endpoints(userId: string, projectId: string) {
    await this.requireProjectMembership(userId, projectId);
    return this.routes.find({
      where: { projectId },
      order: { path: 'ASC', method: 'ASC' },
    });
  }

  async testCasesForProject(userId: string, projectId: string) {
    await this.requireProjectMembership(userId, projectId);
    const projectSpecs = await this.specs.find({
      where: { projectId },
      select: { id: true },
    });
    const specIds = projectSpecs.map((spec) => spec.id);
    if (!specIds.length) {
      return [];
    }

    return this.testCases
      .createQueryBuilder('testCase')
      .where('testCase.specId IN (:...specIds)', { specIds })
      .orderBy('testCase.createdAt', 'DESC')
      .getMany();
  }

  async logs(userId: string, projectId: string, filters: Record<string, string | undefined>) {
    await this.requireProjectMembership(userId, projectId);
    const query = this.requestLogs
      .createQueryBuilder('log')
      .where('log.projectId = :projectId', { projectId })
      .orderBy('log.createdAt', 'DESC')
      .take(500);

    if (filters.endpoint) {
      query.andWhere('log.path ILIKE :endpoint', { endpoint: `%${filters.endpoint}%` });
    }
    if (filters.method) {
      query.andWhere('log.method = :method', { method: filters.method.toUpperCase() });
    }
    if (filters.status) {
      query.andWhere('CAST(log.responseStatusCode AS TEXT) LIKE :status', {
        status: `${filters.status}%`,
      });
    }

    return query.getMany();
  }

  async analytics(userId: string, projectId: string) {
    await this.requireProjectMembership(userId, projectId);
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const logs = await this.requestLogs.find({
      where: { projectId },
      order: { createdAt: 'ASC' },
      take: 5000,
    });
    const recentLogs = logs.filter((log) => log.createdAt >= since);

    const requestsByEndpoint = this.countBy(
      recentLogs,
      (log) => `${log.method} ${log.path}`,
    ).map(([endpoint, count]) => ({ endpoint, count }));

    const statusDistribution = this.countBy(
      recentLogs,
      (log) => String(log.responseStatusCode),
    ).map(([status, count]) => ({ status, count }));

    const requestsOverTime = this.countBy(recentLogs, (log) => {
      const date = new Date(log.createdAt);
      date.setMinutes(0, 0, 0);
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }).map(([time, count]) => ({ time, count }));

    const groupedByEndpoint = new Map<string, MockRequestLog[]>();
    recentLogs.forEach((log) => {
      const endpoint = `${log.method} ${log.path}`;
      groupedByEndpoint.set(endpoint, [...(groupedByEndpoint.get(endpoint) ?? []), log]);
    });

    const slowestEndpoints = [...groupedByEndpoint.entries()]
      .map(([endpoint, endpointLogs]) => ({
        endpoint,
        avgResponseTime:
          endpointLogs.reduce((total, log) => total + log.durationMs, 0) / endpointLogs.length,
        requests: endpointLogs.length,
      }))
      .sort((a, b) => b.avgResponseTime - a.avgResponseTime)
      .slice(0, 10);

    return {
      requestsByEndpoint,
      requestsOverTime,
      statusDistribution,
      slowestEndpoints,
    };
  }

  private async requireProjectMembership(
    userId: string,
    projectId: string,
    minimumRole: WorkspaceRole = WorkspaceRole.VIEWER,
  ) {
    const project = await this.projects.findOne({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException('Project not found');
    }

    const membership = await this.members.findOne({
      where: { userId, workspaceId: project.workspaceId },
    });
    if (!membership) {
      throw new NotFoundException('Project not found');
    }

    if (this.roleRank(membership.role) < this.roleRank(minimumRole)) {
      throw new ForbiddenException('Insufficient project permissions');
    }

    return { project, membership };
  }

  private async replaceRoutesFromSpec(projectId: string, spec: ApiSpec) {
    const routes = this.routesFromSpec(spec);
    await this.routes.delete({ projectId });
    if (!routes.length) {
      return;
    }

    await this.routes.save(routes);
  }

  private routesFromSpec(spec: ApiSpec) {
    const paths = this.asRecord(spec.document.paths) ?? {};
    return Object.entries(paths).flatMap(([path, pathItem]) => {
      const operations = this.asRecord(pathItem) ?? {};
      return Object.values(HttpMethod).flatMap((method) => {
        const operation = this.asRecord(operations[method.toLowerCase()]);
        if (!operation) {
          return [];
        }

        return [
          this.routes.create({
            projectId: spec.projectId,
            specId: spec.id,
            method,
            path,
            requestSchema: this.requestSchema(operation),
            statusCode: this.responseStatus(operation),
            responseHeaders: { 'content-type': 'application/json' },
            responseBody: this.responseExample(operation),
            latencyMs: 0,
            enabled: true,
          }),
        ];
      });
    });
  }

  private requestSchema(operation: Record<string, unknown>) {
    const requestBody = this.asRecord(operation.requestBody);
    const content = this.asRecord(requestBody?.content);
    const jsonContent = this.asRecord(content?.['application/json']);
    return this.asRecord(jsonContent?.schema) ?? null;
  }

  private responseStatus(operation: Record<string, unknown>) {
    const responses = this.asRecord(operation.responses);
    const status = Object.keys(responses ?? {}).find((key) => /^\d{3}$/.test(key));
    return status ? Number(status) : 200;
  }

  private responseExample(operation: Record<string, unknown>) {
    const responses = this.asRecord(operation.responses);
    const response = this.asRecord(responses?.[String(this.responseStatus(operation))]);
    const content = this.asRecord(response?.content);
    const jsonContent = this.asRecord(content?.['application/json']);

    if (jsonContent?.example !== undefined) {
      return jsonContent.example;
    }

    const schema = this.asRecord(jsonContent?.schema);
    return this.sampleFromSchema(schema);
  }

  private sampleFromSchema(schema: Record<string, unknown> | null): unknown {
    if (!schema) {
      return {};
    }
    if (schema.example !== undefined) {
      return schema.example;
    }
    if (schema.type === 'array') {
      return [this.sampleFromSchema(this.asRecord(schema.items))];
    }
    if (schema.type === 'object' || schema.properties) {
      const properties = this.asRecord(schema.properties) ?? {};
      return Object.fromEntries(
        Object.entries(properties).map(([key, value]) => [
          key,
          this.sampleFromSchema(this.asRecord(value)),
        ]),
      );
    }
    if (schema.type === 'integer' || schema.type === 'number') {
      return 1;
    }
    if (schema.type === 'boolean') {
      return true;
    }

    return 'string';
  }

  private specName(document: Record<string, unknown>) {
    const info = this.asRecord(document.info);
    return typeof info?.title === 'string' ? info.title : 'API Spec';
  }

  private specVersion(document: Record<string, unknown>) {
    const info = this.asRecord(document.info);
    return typeof info?.version === 'string' ? info.version : '1.0.0';
  }

  private defaultProjectSpec(project: Project) {
    return {
      openapi: '3.0.0',
      info: {
        title: project.name,
        version: '1.0.0',
      },
      paths: {},
    };
  }

  private asRecord(value: unknown) {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  }

  private countBy<T>(items: T[], keyFor: (item: T) => string) {
    const counts = new Map<string, number>();
    items.forEach((item) => {
      const key = keyFor(item);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });

    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }

  private roleRank(role: WorkspaceRole) {
    return {
      [WorkspaceRole.VIEWER]: 1,
      [WorkspaceRole.MEMBER]: 2,
      [WorkspaceRole.ADMIN]: 3,
      [WorkspaceRole.OWNER]: 4,
    }[role];
  }
}
