import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { asRecord } from '../../common/openapi/json';
import { AiTestCase, TestCaseStatus } from '../../database/entities/ai-test-case.entity';
import { ApiSpec } from '../../database/entities/api-spec.entity';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { AiGateway } from './ai.gateway';
import { BUILT_IN_MODEL, GenerateTestCasesJob, TestCase, TestCaseKind } from './ai.types';
import { fallbackTestCases } from './fallback-test-cases';
import { OpenAIService } from './openai.service';

const KINDS: TestCaseKind[] = ['happy_path', 'edge_case', 'error_case'];

@Injectable()
export class TestGeneratorService {
  private readonly logger = new Logger(TestGeneratorService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly openai: OpenAIService,
    private readonly gateway: AiGateway,
  ) {}

  async generateTestCases({ endpointId, requestedById }: GenerateTestCasesJob) {
    const route = await this.dataSource.getRepository(MockRoute).findOne({
      where: { id: endpointId },
      relations: { scenarios: true },
    });
    if (!route) {
      throw new NotFoundException(`Endpoint ${endpointId} not found`);
    }

    const suggested = await this.askModel(route);
    const saved = await this.replaceDrafts(
      route,
      suggested.length ? suggested : fallbackTestCases(route),
      suggested.length ? this.openai.getModel() : BUILT_IN_MODEL,
      requestedById,
    );

    this.gateway.emitTestsGenerated(route.projectId, {
      endpointId: route.id,
      projectId: route.projectId,
      testCases: saved,
    });
    return saved;
  }

  /** Returns an empty list when there is no API key or the answer cannot be used. */
  private async askModel(route: MockRoute): Promise<TestCase[]> {
    if (!this.openai.isConfigured()) {
      return [];
    }

    try {
      const result = await this.openai.completeJson<{ testCases?: Partial<TestCase>[] }>(
        this.buildPrompt(route),
      );
      const testCases = Array.isArray(result?.testCases) ? result.testCases : [];
      return testCases
        .filter(
          ({ title, expectedResponse }) => typeof title === 'string' && asRecord(expectedResponse),
        )
        .slice(0, 12)
        .map(({ title, description, kind, request, expectedResponse }) => ({
          title: String(title).slice(0, 220),
          description: typeof description === 'string' ? description : String(title),
          kind: KINDS.includes(kind as TestCaseKind) ? (kind as TestCaseKind) : 'happy_path',
          request: asRecord(request) ?? {},
          expectedResponse: asRecord(expectedResponse) ?? {},
        }));
    } catch (error) {
      this.logger.warn(`AI test cases skipped: ${error instanceof Error ? error.message : error}`);
      return [];
    }
  }

  /** Generating again replaces the earlier drafts of the endpoint. Approved cases stay. */
  private replaceDrafts(route: MockRoute, cases: TestCase[], model: string, createdById: string) {
    const { method, path, specId, projectId } = route;

    return this.dataSource.transaction(async (manager) => {
      const specs = await manager.find(ApiSpec, { where: { projectId }, select: { id: true } });
      await manager.delete(AiTestCase, {
        specId: In(specs.map(({ id }) => id)),
        method,
        path,
        status: TestCaseStatus.DRAFT,
      });
      return manager.save(
        cases.map(({ title, description, request, expectedResponse }) =>
          manager.create(AiTestCase, {
            specId,
            title,
            description,
            method,
            path,
            request,
            expectedResponse,
            model,
            createdById,
          }),
        ),
      );
    });
  }

  private buildPrompt(route: MockRoute) {
    return [
      'Generate exactly 6 API test cases for this endpoint: 2 happy_path, 2 edge_case, and 2 error_case.',
      'Use realistic data such as real-looking names, emails, dates, ids, and addresses.',
      'Return JSON in this shape: {"testCases":[{"title":"...","description":"...","kind":"happy_path|edge_case|error_case","request":{"headers":{},"query":{},"body":{}},"expectedResponse":{"statusCode":200,"body":{}}}]}',
      `Endpoint: ${route.method} ${route.path}`,
      `Request schema: ${JSON.stringify(route.requestSchema ?? {})}`,
      `Default response status: ${route.statusCode}`,
      `Default response body: ${JSON.stringify(route.responseBody ?? {})}`,
    ].join('\n');
  }
}
