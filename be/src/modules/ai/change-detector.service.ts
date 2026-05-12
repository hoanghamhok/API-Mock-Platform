import { Injectable } from '@nestjs/common';
import { ApiSpec } from '../../database/entities/api-spec.entity';
import {
  BreakingChangeReport,
  BreakingChangeSeverity,
} from '../../database/entities/breaking-change-report.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Change, ChangeSeverity, JsonObject } from './ai.types';
import { OpenAIService } from './openai.service';

interface Operation {
  method: string;
  path: string;
  operation: JsonObject;
}

@Injectable()
export class ChangeDetectorService {
  constructor(
    @InjectRepository(BreakingChangeReport)
    private readonly reports: Repository<BreakingChangeReport>,
    private readonly openai: OpenAIService,
  ) {}

  async detectChanges(oldSpec: JsonObject, newSpec: JsonObject): Promise<Change[]> {
    const deterministicChanges = this.detectDeterministicChanges(oldSpec, newSpec);

    try {
      const aiChanges = await this.openai.completeJson<{ changes?: Change[] }>([
        'Compare these two OpenAPI specs and list contract changes.',
        'Classify each change as breaking, non-breaking, or addition.',
        'Breaking includes removed endpoint, changed response/request type, and removed required field.',
        'Return JSON: {"changes":[{"type":"breaking|non-breaking|addition","severity":"low|medium|high|critical","location":"...","description":"..."}]}',
        `OLD_SPEC=${JSON.stringify(oldSpec)}`,
        `NEW_SPEC=${JSON.stringify(newSpec)}`,
      ].join('\n'));

      return this.mergeChanges(deterministicChanges, aiChanges.changes ?? []);
    } catch {
      return deterministicChanges;
    }
  }

  async detectAndSave(
    baseSpec: ApiSpec,
    candidateSpec: ApiSpec,
    requestedById?: string | null,
  ) {
    const changes = await this.detectChanges(baseSpec.document, candidateSpec.document);
    const severity = this.getReportSeverity(changes);

    return this.reports.save(
      this.reports.create({
        baseSpecId: baseSpec.id,
        candidateSpecId: candidateSpec.id,
        severity,
        changes: changes as unknown as Array<Record<string, unknown>>,
        summary: {
          breaking: changes.filter((change) => change.type === 'breaking').length,
          nonBreaking: changes.filter((change) => change.type === 'non-breaking').length,
          additions: changes.filter((change) => change.type === 'addition').length,
        },
        model: this.openai.getModel(),
        requestedById: requestedById ?? null,
      }),
    );
  }

  private detectDeterministicChanges(oldSpec: JsonObject, newSpec: JsonObject): Change[] {
    const changes: Change[] = [];
    const oldOperations = this.getOperations(oldSpec);
    const newOperations = this.getOperations(newSpec);
    const oldByKey = new Map(oldOperations.map((operation) => [this.operationKey(operation), operation]));
    const newByKey = new Map(newOperations.map((operation) => [this.operationKey(operation), operation]));

    for (const [key, oldOperation] of oldByKey) {
      const newOperation = newByKey.get(key);
      if (!newOperation) {
        changes.push({
          type: 'breaking',
          severity: 'critical',
          location: `${oldOperation.method} ${oldOperation.path}`,
          description: `Endpoint ${oldOperation.method} ${oldOperation.path} was removed.`,
        });
        continue;
      }

      changes.push(...this.compareSchemas(oldOperation, newOperation));
    }

    for (const [key, operation] of newByKey) {
      if (!oldByKey.has(key)) {
        changes.push({
          type: 'addition',
          severity: 'low',
          location: `${operation.method} ${operation.path}`,
          description: `Endpoint ${operation.method} ${operation.path} was added.`,
        });
      }
    }

    return changes;
  }

  private compareSchemas(oldOperation: Operation, newOperation: Operation): Change[] {
    const changes: Change[] = [];
    const oldSchemas = this.collectSchemas(oldOperation.operation);
    const newSchemas = this.collectSchemas(newOperation.operation);

    for (const [location, oldSchema] of oldSchemas) {
      const newSchema = newSchemas.get(location);
      if (!newSchema) {
        continue;
      }

      const oldType = this.schemaType(oldSchema);
      const newType = this.schemaType(newSchema);
      if (oldType && newType && oldType !== newType) {
        changes.push({
          type: 'breaking',
          severity: 'high',
          location: `${oldOperation.method} ${oldOperation.path} ${location}`,
          description: `Schema type changed from ${oldType} to ${newType}.`,
        });
      }

      for (const field of this.removedRequiredFields(oldSchema, newSchema)) {
        changes.push({
          type: 'breaking',
          severity: 'high',
          location: `${oldOperation.method} ${oldOperation.path} ${location}.${field}`,
          description: `Required field "${field}" was removed.`,
        });
      }
    }

    return changes;
  }

  private getOperations(spec: JsonObject): Operation[] {
    const paths = this.asObject(spec.paths);
    const methods = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options']);

    return Object.entries(paths).flatMap(([path, pathItem]) =>
      Object.entries(this.asObject(pathItem))
        .filter(([method]) => methods.has(method.toLowerCase()))
        .map(([method, operation]) => ({
          method: method.toUpperCase(),
          path,
          operation: this.asObject(operation),
        })),
    );
  }

  private collectSchemas(operation: JsonObject) {
    const schemas = new Map<string, JsonObject>();
    const requestBody = this.asObject(operation.requestBody);
    const requestContent = this.asObject(requestBody.content);
    for (const [contentType, media] of Object.entries(requestContent)) {
      const schema = this.asObject(this.asObject(media).schema);
      if (Object.keys(schema).length > 0) {
        schemas.set(`requestBody.${contentType}`, schema);
      }
    }

    const responses = this.asObject(operation.responses);
    for (const [status, response] of Object.entries(responses)) {
      const content = this.asObject(this.asObject(response).content);
      for (const [contentType, media] of Object.entries(content)) {
        const schema = this.asObject(this.asObject(media).schema);
        if (Object.keys(schema).length > 0) {
          schemas.set(`responses.${status}.${contentType}`, schema);
        }
      }
    }

    return schemas;
  }

  private removedRequiredFields(oldSchema: JsonObject, newSchema: JsonObject) {
    const oldRequired = new Set(this.stringArray(oldSchema.required));
    const newRequired = new Set(this.stringArray(newSchema.required));
    return [...oldRequired].filter((field) => !newRequired.has(field));
  }

  private schemaType(schema: JsonObject) {
    const type = schema.type;
    return Array.isArray(type) ? type.join('|') : typeof type === 'string' ? type : null;
  }

  private mergeChanges(base: Change[], extra: Change[]) {
    const seen = new Set<string>();
    return [...base, ...extra.filter((change) => this.isChange(change))].filter((change) => {
      const key = `${change.type}:${change.severity}:${change.location}:${change.description}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }

  private isChange(change: Change): change is Change {
    return (
      ['breaking', 'non-breaking', 'addition'].includes(change.type) &&
      ['low', 'medium', 'high', 'critical'].includes(change.severity) &&
      typeof change.location === 'string' &&
      typeof change.description === 'string'
    );
  }

  private getReportSeverity(changes: Change[]) {
    const order: Record<ChangeSeverity, number> = {
      low: 1,
      medium: 2,
      high: 3,
      critical: 4,
    };
    const severity = changes.reduce<ChangeSeverity>(
      (highest, change) => (order[change.severity] > order[highest] ? change.severity : highest),
      'low',
    );

    return severity as BreakingChangeSeverity;
  }

  private operationKey(operation: Operation) {
    return `${operation.method} ${operation.path}`;
  }

  private asObject(value: unknown): JsonObject {
    return typeof value === 'object' && value !== null ? (value as JsonObject) : {};
  }

  private stringArray(value: unknown) {
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  }
}
