import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource, EntityManager, Not } from 'typeorm';
import { sha256 } from '../../common/hash';
import { asRecord, JsonObject } from '../../common/openapi/json';
import {
  assertOpenApiDocument,
  buildMockRoutes,
  MockRouteDefinition,
} from '../../common/openapi/mock-routes';
import { ApiSpec, ApiSpecFormat } from '../../database/entities/api-spec.entity';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { MockScenario } from '../../database/entities/mock-scenario.entity';
import { Project } from '../../database/entities/project.entity';
import { ValidatorService } from '../mock-engine/validator.service';

export interface NewSpec {
  projectId: string;
  userId: string;
  document: unknown;
  format: ApiSpecFormat;
  fallbackName?: string;
}

@Injectable()
export class SpecsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly validator: ValidatorService,
  ) {}

  /** Makes a document the active spec of a project and rebuilds its mock routes, all or nothing. */
  async activate({ projectId, userId, document, format, fallbackName }: NewSpec): Promise<ApiSpec> {
    assertOpenApiDocument(document);
    const routes = buildMockRoutes(document);
    this.assertSchemasCompile(routes);

    const info = asRecord(document.info);
    const contentHash = sha256(JSON.stringify(document));

    return this.dataSource.transaction(async (manager) => {
      // Two people saving the same project at the same time take turns here.
      await manager.findOneOrFail(Project, {
        where: { id: projectId },
        lock: { mode: 'pessimistic_write' },
      });

      const specs = manager.getRepository(ApiSpec);
      const active = await specs.findOne({
        where: { projectId, isActive: true },
        order: { createdAt: 'DESC' },
      });

      let spec = active;
      if (!spec || spec.contentHash !== contentHash) {
        // Saving an unchanged document does not create a version, otherwise "Detect changes"
        // would compare two identical ones.
        await specs.update({ projectId, isActive: true }, { isActive: false });
        spec = await specs.save(
          specs.create({
            projectId,
            name: text(info?.title, fallbackName ?? 'API Spec', 160),
            version: text(info?.version, '1.0.0', 80),
            format,
            document,
            contentHash,
            isActive: true,
            uploadedById: userId,
          }),
        );
      }

      await this.syncRoutes(manager, spec, routes);
      return spec;
    });
  }

  /** A new project starts with a valid document that has no endpoints yet. */
  activateEmpty(project: Project, userId: string): Promise<ApiSpec> {
    return this.activate({
      projectId: project.id,
      userId,
      format: ApiSpecFormat.JSON,
      document: { openapi: '3.0.0', info: { title: project.name, version: '1.0.0' }, paths: {} },
    });
  }

  private async syncRoutes(
    manager: EntityManager,
    spec: ApiSpec,
    definitions: MockRouteDefinition[],
  ) {
    const { projectId, id: specId } = spec;
    const routes = manager.getRepository(MockRoute);

    if (definitions.length) {
      // An upsert keeps the id of a route that is still in the spec, and request logs point at it.
      await routes.upsert(
        definitions.map((definition) => ({
          projectId,
          specId,
          method: definition.method,
          path: definition.path,
          requestSchema: definition.requestSchema,
          statusCode: definition.statusCode,
          responseHeaders: definition.responseHeaders,
          responseBody: definition.responseBody,
        })) as never,
        ['projectId', 'method', 'path'],
      );
    }
    // Whatever still belongs to an older spec is no longer in the document.
    await routes.delete({ projectId, specId: Not(specId) });

    const saved = await routes.find({
      where: { projectId },
      select: { id: true, method: true, path: true },
    });
    const routeIds = new Map(saved.map((route) => [`${route.method} ${route.path}`, route.id]));
    const scenarios = definitions.flatMap((definition) =>
      definition.scenarios.map((scenario) => ({
        ...scenario,
        projectId,
        routeId: routeIds.get(`${definition.method} ${definition.path}`),
      })),
    );

    await manager.delete(MockScenario, { projectId });
    if (scenarios.length) {
      await manager.insert(MockScenario, scenarios as never);
    }
  }

  private assertSchemasCompile(routes: MockRouteDefinition[]) {
    for (const { method, path, requestSchema } of routes) {
      if (!requestSchema) {
        continue;
      }
      try {
        this.validator.compile(requestSchema as JsonObject);
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'invalid schema';
        throw new BadRequestException(`${method} ${path}: request body ${reason}`);
      }
    }
  }
}

function text(value: unknown, fallback: string, maxLength: number) {
  return (typeof value === 'string' && value.trim() ? value.trim() : fallback).slice(0, maxLength);
}
