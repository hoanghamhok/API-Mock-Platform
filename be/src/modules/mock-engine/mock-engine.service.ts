import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HttpMethod } from '../../database/entities/http-method.enum';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { Project } from '../../database/entities/project.entity';
import { RequestLogPayload, RequestLogService } from './request-log.service';
import { ScenarioService } from './scenario.service';
import { ValidatorService } from './validator.service';

export interface MockRequestContext {
  projectId: string;
  method: HttpMethod;
  path: string;
  query: Record<string, unknown>;
  headers: Record<string, unknown>;
  body: unknown;
  scenarioName?: string;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface MockEngineResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: unknown;
}

@Injectable()
export class MockEngineService {
  constructor(
    @InjectRepository(MockRoute)
    private readonly routes: Repository<MockRoute>,
    private readonly scenarios: ScenarioService,
    private readonly validator: ValidatorService,
    private readonly requestLogService: RequestLogService,
    @InjectRepository(Project)
    private readonly projects: Repository<Project>,
  ) {}

  async handleRequest(context: MockRequestContext): Promise<MockEngineResponse> {
    const startedAt = Date.now();
    let route: MockRoute | null = null;

    // Deleted and made-up projects are turned away before anything is logged for them.
    if (!(await this.projects.existsBy({ id: context.projectId }))) {
      throw new NotFoundException('Mock project not found');
    }

    try {
      route = await this.matchEndpoint(context.projectId, context.method, context.path);

      const validation = this.validator.validate(context.body, route.requestSchema);
      if (!validation.valid) {
        const body = {
          message: 'Request body validation failed',
          errors: validation.errors,
        };

        await this.logRequest(context, route, 400, body, startedAt);
        return { statusCode: 400, headers: {}, body };
      }

      const scenario = await this.scenarios.getScenario(route.id, context.scenarioName);
      if (context.scenarioName && !scenario) {
        throw new NotFoundException({
          message: `No mock scenario named "${context.scenarioName}" found for ${context.method} ${context.path}`,
          projectId: context.projectId,
          routeId: route.id,
          scenarioName: context.scenarioName,
        });
      }

      const resolvedScenario = this.scenarios.resolveScenario(route, scenario);

      if (resolvedScenario.latencyMs > 0) {
        await this.delay(resolvedScenario.latencyMs);
      }

      await this.logRequest(
        context,
        route,
        resolvedScenario.statusCode,
        resolvedScenario.responseBody,
        startedAt,
      );

      return {
        statusCode: resolvedScenario.statusCode,
        headers: resolvedScenario.responseHeaders,
        body: resolvedScenario.responseBody,
      };
    } catch (error) {
      if (!(error instanceof NotFoundException)) {
        throw error;
      }

      const body = error.getResponse();
      await this.logRequest(context, route, 404, body, startedAt);

      return {
        statusCode: 404,
        headers: {},
        body,
      };
    }
  }

  async matchEndpoint(projectId: string, method: HttpMethod | string, path: string) {
    const normalizedMethod = method.toUpperCase() as HttpMethod;
    const normalizedPath = this.normalizePath(path);
    const routes = await this.routes.find({
      where: {
        projectId,
        method: normalizedMethod,
        enabled: true,
      },
    });

    const matchedRoute = routes
      .map((route) => ({
        route,
        score: this.getRouteScore(route.path),
        matched: this.pathToRegex(route.path).test(normalizedPath),
      }))
      .filter((candidate) => candidate.matched)
      .sort((a, b) => b.score - a.score)[0]?.route;

    if (!matchedRoute) {
      throw new NotFoundException({
        message: `No mock endpoint found for ${normalizedMethod} ${normalizedPath}`,
        projectId,
        method: normalizedMethod,
        path: normalizedPath,
      });
    }

    return matchedRoute;
  }

  private pathToRegex(routePath: string) {
    const normalizedRoutePath = this.normalizePath(routePath);
    const segments = normalizedRoutePath.split('/').filter(Boolean);
    const pattern = segments
      .map((segment) => {
        if (segment.startsWith(':')) {
          return '[^/]+';
        }

        // A segment can mix text and parameters, for example "{name}.json".
        return segment
          .split(/\{[^}]+\}/)
          .map((text) => this.escapeRegex(text))
          .join('[^/]+');
      })
      .join('/');

    return new RegExp(`^/${pattern}$`);
  }

  private getRouteScore(routePath: string) {
    return this.normalizePath(routePath)
      .split('/')
      .filter(Boolean)
      .reduce((score, segment) => {
        const isParam = segment.startsWith(':') || /\{[^}]+\}/.test(segment);
        return score + (isParam ? 1 : 10);
      }, 0);
  }

  private normalizePath(path: string) {
    const [pathWithoutQuery] = path.split('?');
    const trimmedPath = pathWithoutQuery.trim();

    if (!trimmedPath || trimmedPath === '/') {
      return '/';
    }

    return `/${trimmedPath.replace(/^\/+|\/+$/g, '')}`;
  }

  private escapeRegex(value: string) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  private async logRequest(
    context: MockRequestContext,
    route: MockRoute | null,
    responseStatusCode: number,
    responseBody: unknown,
    startedAt: number,
  ) {
    const payload: RequestLogPayload = {
      projectId: context.projectId,
      routeId: route?.id ?? null,
      method: context.method,
      path: context.path,
      query: context.query,
      requestHeaders: context.headers,
      requestBody: context.body,
      responseStatusCode,
      responseBody,
      durationMs: Date.now() - startedAt,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      createdAt: new Date(startedAt).toISOString(),
    };

    await this.requestLogService.saveLog(payload);
  }

  private delay(ms: number) {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }
}
