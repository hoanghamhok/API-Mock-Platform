import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiTestCase } from '../../database/entities/ai-test-case.entity';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { AiGateway } from './ai.gateway';
import { JsonObject, TestCase, TestCaseKind } from './ai.types';
import { OpenAIService } from './openai.service';

@Injectable()
export class TestGeneratorService {
  constructor(
    @InjectRepository(MockRoute)
    private readonly routes: Repository<MockRoute>,
    @InjectRepository(AiTestCase)
    private readonly testCases: Repository<AiTestCase>,
    private readonly openai: OpenAIService,
    private readonly gateway: AiGateway,
  ) {}

  async generateTestCases(endpointId: string, requestedById?: string | null): Promise<TestCase[]> {
    const endpoint = await this.routes.findOne({ where: { id: endpointId } });
    if (!endpoint) {
      throw new NotFoundException(`Endpoint ${endpointId} not found`);
    }

    let cases: TestCase[];
    try {
      const result = await this.openai.completeJson<{ testCases?: TestCase[] }>(
        this.buildPrompt(endpoint),
      );
      cases = this.normalizeTestCases(result.testCases ?? [], endpoint);
    } catch {
      cases = this.fallbackTestCases(endpoint);
    }

    const saved = await this.testCases.save(
      cases.map((testCase) =>
        this.testCases.create({
          specId: endpoint.specId,
          title: testCase.title,
          description: testCase.description,
          method: endpoint.method,
          path: endpoint.path,
          request: testCase.request,
          expectedResponse: testCase.expectedResponse,
          model: this.openai.getModel(),
          createdById: requestedById ?? null,
        }),
      ),
    );

    this.gateway.emitTestsGenerated(endpoint.projectId, {
      endpointId: endpoint.id,
      projectId: endpoint.projectId,
      testCases: saved,
    });

    return cases;
  }

  private buildPrompt(endpoint: MockRoute) {
    return [
      'Generate exactly 6 API test cases for this endpoint: 2 happy_path, 2 edge_case, and 2 error_case.',
      'Use realistic data such as real-looking names, emails, dates, ids, and addresses.',
      'Return JSON in this shape: {"testCases":[{"title":"...","description":"...","kind":"happy_path|edge_case|error_case","method":"...","path":"...","request":{},"expectedResponse":{}}]}',
      `Endpoint: ${endpoint.method} ${endpoint.path}`,
      `Request schema: ${JSON.stringify(endpoint.requestSchema ?? {})}`,
      `Default response status: ${endpoint.statusCode}`,
      `Default response body: ${JSON.stringify(endpoint.responseBody ?? {})}`,
    ].join('\n');
  }

  private normalizeTestCases(testCases: TestCase[], endpoint: MockRoute): TestCase[] {
    const validKinds: TestCaseKind[] = ['happy_path', 'edge_case', 'error_case'];
    const normalized = testCases
      .filter((testCase) => typeof testCase.title === 'string')
      .map((testCase, index) => ({
        title: testCase.title.slice(0, 220),
        description: testCase.description || testCase.title,
        kind: validKinds.includes(testCase.kind) ? testCase.kind : this.kindForIndex(index),
        method: endpoint.method,
        path: endpoint.path,
        request: this.asObject(testCase.request),
        expectedResponse: this.asObject(testCase.expectedResponse),
      }));

    return normalized.length === 6 ? normalized : this.fallbackTestCases(endpoint);
  }

  private fallbackTestCases(endpoint: MockRoute): TestCase[] {
    const baseRequest = this.sampleRequest(endpoint.requestSchema);
    const response = this.asObject(endpoint.responseBody);

    return [
      this.caseFor(endpoint, 'happy_path', 'Create a valid request for Linh Nguyen', baseRequest, response),
      this.caseFor(endpoint, 'happy_path', 'Create a valid request for Minh Tran', {
        ...baseRequest,
        email: 'minh.tran@example.com',
        name: 'Minh Tran',
      }, response),
      this.caseFor(endpoint, 'edge_case', 'Use boundary length and optional fields', {
        ...baseRequest,
        name: 'A',
      }, response),
      this.caseFor(endpoint, 'edge_case', 'Use a future ISO date', {
        ...baseRequest,
        date: '2026-12-31',
      }, response),
      this.caseFor(endpoint, 'error_case', 'Reject missing required data', {}, {
        statusCode: 400,
        message: 'Request body validation failed',
      }),
      this.caseFor(endpoint, 'error_case', 'Reject invalid email format', {
        ...baseRequest,
        email: 'not-an-email',
      }, {
        statusCode: 400,
        message: 'Request body validation failed',
      }),
    ];
  }

  private caseFor(
    endpoint: MockRoute,
    kind: TestCaseKind,
    title: string,
    request: JsonObject,
    expectedResponse: JsonObject,
  ): TestCase {
    return {
      title,
      description: `${kind.replace('_', ' ')} for ${endpoint.method} ${endpoint.path}`,
      kind,
      method: endpoint.method,
      path: endpoint.path,
      request,
      expectedResponse,
    };
  }

  private sampleRequest(schema: unknown): JsonObject {
    const objectSchema = this.asObject(schema);
    const properties = this.asObject(objectSchema.properties);
    if (Object.keys(properties).length === 0) {
      return {
        name: 'Linh Nguyen',
        email: 'linh.nguyen@example.com',
        date: '2026-05-12',
      };
    }

    return Object.entries(properties).reduce<JsonObject>((sample, [key, value]) => {
      const property = this.asObject(value);
      sample[key] = this.sampleValue(key, property);
      return sample;
    }, {});
  }

  private sampleValue(key: string, schema: JsonObject) {
    if (schema.example !== undefined) {
      return schema.example;
    }

    if (schema.format === 'email' || key.toLowerCase().includes('email')) {
      return 'linh.nguyen@example.com';
    }
    if (schema.format === 'date') {
      return '2026-05-12';
    }
    if (schema.format === 'date-time') {
      return '2026-05-12T09:30:00.000Z';
    }
    if (schema.format === 'uuid' || key.toLowerCase().endsWith('id')) {
      return '7f1b0f7c-1f4d-4e8d-9f3a-1d1a6c7d8e9f';
    }
    if (schema.type === 'number') {
      return 42.5;
    }
    if (schema.type === 'integer') {
      return 42;
    }
    if (schema.type === 'boolean') {
      return true;
    }
    if (schema.type === 'array') {
      return ['Linh Nguyen'];
    }

    return key.toLowerCase().includes('name') ? 'Linh Nguyen' : 'realistic sample';
  }

  private kindForIndex(index: number): TestCaseKind {
    if (index < 2) {
      return 'happy_path';
    }
    if (index < 4) {
      return 'edge_case';
    }
    return 'error_case';
  }

  private asObject(value: unknown): JsonObject {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as JsonObject)
      : {};
  }
}
