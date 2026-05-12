import { All, Controller, Param, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { HttpMethod } from '../../database/entities/mock-route.entity';
import { MockEngineService } from './mock-engine.service';

@Controller()
export class MockEngineController {
  constructor(private readonly mockEngineService: MockEngineService) {}

  @All('/mock/:projectId/*')
  async handleMockRequest(
    @Param('projectId') projectId: string,
    @Req() request: Request,
    @Res() response: Response,
  ) {
    const result = await this.mockEngineService.handleRequest({
      projectId,
      method: request.method.toUpperCase() as HttpMethod,
      path: this.extractMockPath(request, projectId),
      query: request.query as Record<string, unknown>,
      headers: request.headers as Record<string, unknown>,
      body: request.body,
      scenarioName: this.getScenarioName(request.headers['x-mock-scenario']),
      ipAddress: request.ip ?? null,
      userAgent: request.headers['user-agent'] ?? null,
    });

    for (const [key, value] of Object.entries(result.headers)) {
      response.setHeader(key, value);
    }

    response.status(result.statusCode).send(result.body);
  }

  private extractMockPath(request: Request, projectId: string) {
    const url = new URL(request.originalUrl || request.url, 'http://localhost');
    const prefix = `/mock/${projectId}`;
    const path = decodeURIComponent(url.pathname);

    if (!path.startsWith(prefix)) {
      return '/';
    }

    const mockPath = path.slice(prefix.length);
    return mockPath || '/';
  }

  private getScenarioName(value: string | string[] | undefined) {
    if (Array.isArray(value)) {
      return value[0];
    }

    return value;
  }
}
