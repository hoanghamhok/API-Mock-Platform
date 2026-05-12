import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { MockScenario } from '../../database/entities/mock-scenario.entity';

export interface ResolvedScenario {
  id: string | null;
  name: string;
  statusCode: number;
  responseHeaders: Record<string, string>;
  responseBody: unknown;
  latencyMs: number;
}

@Injectable()
export class ScenarioService {
  constructor(
    @InjectRepository(MockScenario)
    private readonly scenarios: Repository<MockScenario>,
  ) {}

  async getScenario(endpointId: string, scenarioName?: string): Promise<MockScenario | null> {
    const where = scenarioName
      ? { routeId: endpointId, name: scenarioName, enabled: true }
      : { routeId: endpointId, isDefault: true, enabled: true };

    return this.scenarios.findOne({ where });
  }

  resolveScenario(route: MockRoute, scenario: MockScenario | null): ResolvedScenario {
    if (!scenario) {
      return {
        id: null,
        name: 'default',
        statusCode: route.statusCode,
        responseHeaders: route.responseHeaders ?? {},
        responseBody: route.responseBody,
        latencyMs: route.latencyMs ?? 0,
      };
    }

    return {
      id: scenario.id,
      name: scenario.name,
      statusCode: scenario.statusCode,
      responseHeaders: scenario.responseHeaders ?? {},
      responseBody:
        scenario.responseBody ?? this.generateDynamicResponse(scenario.responseSchema),
      latencyMs: scenario.latencyMs ?? 0,
    };
  }

  generateDynamicResponse(schema: Record<string, unknown> | null | undefined): unknown {
    if (!schema || Object.keys(schema).length === 0) {
      return {};
    }

    if ('example' in schema) {
      return schema.example;
    }

    if ('default' in schema) {
      return schema.default;
    }

    const type = this.resolveType(schema);

    if (type === 'object') {
      const properties = this.asRecord(schema.properties);
      const result: Record<string, unknown> = {};

      for (const [key, propertySchema] of Object.entries(properties)) {
        result[key] = this.generateDynamicResponse(this.asRecord(propertySchema));
      }

      return result;
    }

    if (type === 'array') {
      return [this.generateDynamicResponse(this.asRecord(schema.items))];
    }

    if (type === 'integer') {
      return 1;
    }

    if (type === 'number') {
      return 1.25;
    }

    if (type === 'boolean') {
      return true;
    }

    if (type === 'string') {
      return this.stringValue(schema.format);
    }

    return null;
  }

  private resolveType(schema: Record<string, unknown>) {
    if (Array.isArray(schema.type)) {
      return schema.type.find((type) => type !== 'null') as string | undefined;
    }

    return schema.type as string | undefined;
  }

  private asRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  }

  private stringValue(format: unknown) {
    if (format === 'uuid') {
      return '00000000-0000-4000-8000-000000000000';
    }

    if (format === 'email') {
      return 'user@example.com';
    }

    if (format === 'date-time') {
      return new Date(0).toISOString();
    }

    if (format === 'date') {
      return '1970-01-01';
    }

    return 'string';
  }
}
