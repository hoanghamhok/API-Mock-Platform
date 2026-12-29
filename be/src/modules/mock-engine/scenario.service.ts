import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { MockScenario } from '../../database/entities/mock-scenario.entity';
import { sampleFromSchema } from '../../common/openapi/sample';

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
        scenario.responseBody ??
        sampleFromSchema(scenario.responseSchema, scenario.responseSchema ?? {}),
      latencyMs: scenario.latencyMs ?? 0,
    };
  }
}
