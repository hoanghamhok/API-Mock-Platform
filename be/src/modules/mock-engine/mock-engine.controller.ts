import {
  All,
  Controller,
  MethodNotAllowedException,
  NotFoundException,
  Param,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { isUUID } from 'class-validator';
import { Request, Response } from 'express';
import { MockRateLimitGuard } from '../../common/guards/mock-rate-limit.guard';
import { HttpMethod } from '../../database/entities/http-method.enum';
import { MockEngineService } from './mock-engine.service';

@Controller()
@SkipThrottle()
export class MockEngineController {
  constructor(private readonly mockEngineService: MockEngineService) {}

  @All('/mock/:projectId/*')
  @UseGuards(MockRateLimitGuard)
  async handleMockRequest(
    @Param('projectId') projectId: string,
    @Req() request: Request,
    @Res() response: Response,
  ) {
    if (!isUUID(projectId)) {
      throw new NotFoundException('Mock project not found');
    }
    const method = request.method.toUpperCase() as HttpMethod;
    if (!Object.values(HttpMethod).includes(method)) {
      throw new MethodNotAllowedException(`${method} is not supported by the mock server`);
    }

    const result = await this.mockEngineService.handleRequest({
      projectId,
      method,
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

    // json() and not send(): send(1) would mean "status 1" and send("a") would not be valid JSON.
    response.status(result.statusCode).json(result.body);
  }

  private extractMockPath(request: Request, projectId: string) {
    const url = new URL(request.originalUrl || request.url, 'http://localhost');
    const prefix = `/mock/${projectId}`;
    // decodeURI leaves %2F alone, so /files/a%2Fb still has two segments.
    const path = decodeURI(url.pathname);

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
