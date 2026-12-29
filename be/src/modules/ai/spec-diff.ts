import { asRecord, JsonObject } from '../../common/openapi/json';
import { pickJsonMedia } from '../../common/openapi/media';
import { resolveRef } from '../../common/openapi/refs';
import { schemaType } from '../../common/openapi/sample';
import { HttpMethod } from '../../database/entities/http-method.enum';
import { Change, ChangeSeverity, ChangeType } from './ai.types';

type Direction = 'request' | 'response';

interface Operation {
  name: string;
  parameters: Map<string, JsonObject>;
  requestBody: JsonObject | null;
  responses: JsonObject;
}

/**
 * Lists what changed between two OpenAPI documents, without any AI.
 *
 * The same edit can be harmless on one side and break clients on the other. A request may only
 * become more permissive: everything clients send today must still be accepted. A response may
 * only become stricter: everything the server sends tomorrow must already be understood.
 *
 * Not compared: limits such as maxLength, oneOf and anyOf, and path parameters.
 */
export function diffSpecs(oldSpec: JsonObject, newSpec: JsonObject): Change[] {
  const changes: Change[] = [];
  const oldOperations = readOperations(oldSpec);
  const newOperations = readOperations(newSpec);

  for (const [key, oldOperation] of oldOperations) {
    const newOperation = newOperations.get(key);
    if (newOperation) {
      new OperationDiff(oldSpec, newSpec, oldOperation.name, changes).run(
        oldOperation,
        newOperation,
      );
    } else {
      changes.push({
        type: 'breaking',
        severity: 'critical',
        location: oldOperation.name,
        description: `Endpoint ${oldOperation.name} was removed.`,
      });
    }
  }
  for (const [key, operation] of newOperations) {
    if (!oldOperations.has(key)) {
      changes.push({
        type: 'addition',
        severity: 'low',
        location: operation.name,
        description: `Endpoint ${operation.name} was added.`,
      });
    }
  }
  return changes;
}

class OperationDiff {
  /** Pairs already compared in this body. Schemas refer to each other, some even to themselves. */
  private seen = new Map<JsonObject, Set<JsonObject>>();

  constructor(
    private readonly oldSpec: JsonObject,
    private readonly newSpec: JsonObject,
    private readonly name: string,
    private readonly changes: Change[],
  ) {}

  run(oldOperation: Operation, newOperation: Operation) {
    this.compareParameters(oldOperation.parameters, newOperation.parameters);

    if (
      newOperation.requestBody?.required === true &&
      oldOperation.requestBody?.required !== true
    ) {
      this.report('breaking', 'high', 'request', 'The request body is now required.');
    }
    this.compareBodies(
      jsonSchemaOf(oldOperation.requestBody),
      jsonSchemaOf(newOperation.requestBody),
      'request',
      'request',
    );

    this.compareResponses(oldOperation.responses, newOperation.responses);
  }

  private compareParameters(
    oldParameters: Map<string, JsonObject>,
    newParameters: Map<string, JsonObject>,
  ) {
    for (const [key, oldParameter] of oldParameters) {
      const newParameter = newParameters.get(key);
      if (!newParameter) {
        this.report('non-breaking', 'medium', key, 'The parameter was removed.');
        continue;
      }
      if (newParameter.required === true && oldParameter.required !== true) {
        this.report('breaking', 'high', key, 'The parameter is now required.');
      }
      this.compareBodies(oldParameter.schema, newParameter.schema, 'request', key);
    }

    for (const [key, parameter] of newParameters) {
      if (oldParameters.has(key)) {
        continue;
      }
      if (parameter.required === true) {
        this.report('breaking', 'high', key, 'A required parameter was added.');
      } else {
        this.report('addition', 'low', key, 'An optional parameter was added.');
      }
    }
  }

  private compareResponses(oldResponses: JsonObject, newResponses: JsonObject) {
    for (const [status, oldResponse] of Object.entries(oldResponses)) {
      const location = `response ${status}`;
      if (!Object.hasOwn(newResponses, status)) {
        const wasSuccess = status.startsWith('2');
        this.report(
          wasSuccess ? 'breaking' : 'non-breaking',
          wasSuccess ? 'high' : 'low',
          location,
          'The response was removed.',
        );
        continue;
      }

      const oldBody = jsonSchemaOf(resolveRef(oldResponse, this.oldSpec));
      const newBody = jsonSchemaOf(resolveRef(newResponses[status], this.newSpec));
      if (oldBody && !newBody) {
        this.report('breaking', 'high', location, 'The JSON body was removed.');
      }
      this.compareBodies(oldBody, newBody, 'response', location);
    }

    for (const status of Object.keys(newResponses)) {
      if (!Object.hasOwn(oldResponses, status)) {
        this.report('addition', 'low', `response ${status}`, 'The response was added.');
      }
    }
  }

  private compareBodies(...body: Parameters<OperationDiff['compareSchemas']>) {
    this.seen = new Map();
    this.compareSchemas(...body);
  }

  private compareSchemas(
    oldInput: unknown,
    newInput: unknown,
    direction: Direction,
    location: string,
  ) {
    const oldSchema = flatten(oldInput, this.oldSpec, direction);
    const newSchema = flatten(newInput, this.newSpec, direction);
    if (!oldSchema || !newSchema || !this.isFirstVisit(oldSchema.source, newSchema.source)) {
      return;
    }

    if (!isCompatible(oldSchema.types, newSchema.types, direction)) {
      const before = oldSchema.types?.join(' | ') ?? 'any type';
      const after = newSchema.types?.join(' | ') ?? 'any type';
      this.report('breaking', 'high', location, `The type changed from ${before} to ${after}.`);
      return;
    }
    if (!isCompatible(oldSchema.enum, newSchema.enum, direction)) {
      if (direction === 'request') {
        this.report('breaking', 'high', location, 'Some values are no longer accepted.');
      } else {
        this.report(
          'breaking',
          'medium',
          location,
          'The server may send values that are new to clients.',
        );
      }
    }

    this.compareFields(oldSchema, newSchema, direction, location);
    this.compareSchemas(oldSchema.items, newSchema.items, direction, `${location}[]`);
  }

  private compareFields(
    oldSchema: FlatSchema,
    newSchema: FlatSchema,
    direction: Direction,
    location: string,
  ) {
    for (const [name, oldField] of Object.entries(oldSchema.properties)) {
      const field = `${location}.${name}`;
      if (!Object.hasOwn(newSchema.properties, name)) {
        if (direction === 'request') {
          this.report('non-breaking', 'medium', field, 'The field was removed.');
        } else {
          this.report('breaking', 'high', field, 'The field was removed.');
        }
        continue;
      }
      if (
        direction === 'response' &&
        oldSchema.required.has(name) &&
        !newSchema.required.has(name)
      ) {
        this.report('breaking', 'medium', field, 'The field may now be missing.');
      }
      this.compareSchemas(oldField, newSchema.properties[name], direction, field);
    }

    for (const name of Object.keys(newSchema.properties)) {
      const isNew = !Object.hasOwn(oldSchema.properties, name);
      const becameRequired = newSchema.required.has(name) && !oldSchema.required.has(name);
      if (direction === 'request' && becameRequired) {
        this.report('breaking', 'high', `${location}.${name}`, 'The field is now required.');
      } else if (isNew) {
        this.report('addition', 'low', `${location}.${name}`, 'The field was added.');
      }
    }
  }

  private isFirstVisit(oldSource: JsonObject, newSource: JsonObject) {
    const partners = this.seen.get(oldSource) ?? new Set();
    this.seen.set(oldSource, partners);
    return !partners.has(newSource) && Boolean(partners.add(newSource));
  }

  private report(type: ChangeType, severity: ChangeSeverity, part: string, description: string) {
    this.changes.push({ type, severity, location: `${this.name} ${part}`, description });
  }
}

function readOperations(document: JsonObject) {
  const operations = new Map<string, Operation>();
  for (const [path, value] of Object.entries(asRecord(document.paths) ?? {})) {
    const pathItem = resolveRef(value, document) ?? {};
    for (const method of Object.values(HttpMethod)) {
      const operation = asRecord(pathItem[method.toLowerCase()]);
      if (operation) {
        // Renaming {id} to {petId} does not change the URL.
        operations.set(`${method} ${path.replace(/\{[^}]*\}/g, '{}')}`, {
          name: `${method} ${path}`,
          // The operation comes last, because its parameters override those of the path.
          parameters: readParameters([pathItem.parameters, operation.parameters], document),
          requestBody: resolveRef(operation.requestBody, document),
          responses: asRecord(operation.responses) ?? {},
        });
      }
    }
  }
  return operations;
}

function readParameters(sources: unknown[], document: JsonObject) {
  const parameters = new Map<string, JsonObject>();
  for (const item of sources.flatMap((source) => (Array.isArray(source) ? source : []))) {
    const parameter = resolveRef(item, document);
    if (parameter && parameter.in !== 'path') {
      parameters.set(`${parameter.in} ${parameter.name}`, parameter);
    }
  }
  return parameters;
}

function jsonSchemaOf(holder: JsonObject | null) {
  return pickJsonMedia(holder?.content).media?.schema;
}

interface FlatSchema {
  /** The object inside the document, to notice when we come back to it. */
  source: JsonObject;
  types: string[] | undefined;
  enum: unknown[] | undefined;
  properties: JsonObject;
  required: Set<string>;
  items: unknown;
}

/** Resolves `$ref` and merges the parts of an `allOf`, which is how specs express inheritance. */
function flatten(
  input: unknown,
  document: JsonObject,
  direction: Direction,
  depth = 0,
): FlatSchema | null {
  const schema = resolveRef(input, document);
  if (!schema || depth > 10) {
    return null;
  }

  const flat: FlatSchema = {
    source: schema,
    types: typesOf(schema),
    enum: Array.isArray(schema.enum) ? schema.enum : undefined,
    properties: { ...asRecord(schema.properties) },
    required: new Set(Array.isArray(schema.required) ? schema.required : []),
    items: schema.items,
  };
  for (const part of Array.isArray(schema.allOf) ? schema.allOf : []) {
    const base = flatten(part, document, direction, depth + 1);
    flat.types ??= base?.types;
    flat.enum ??= base?.enum;
    flat.items ??= base?.items;
    flat.properties = { ...base?.properties, ...flat.properties };
    base?.required.forEach((name) => flat.required.add(name));
  }

  // A client never sends readOnly fields and never receives writeOnly ones.
  const hidden = direction === 'request' ? 'readOnly' : 'writeOnly';
  for (const [name, field] of Object.entries(flat.properties)) {
    if (resolveRef(field, document)?.[hidden] === true) {
      delete flat.properties[name];
      flat.required.delete(name);
    }
  }
  return flat;
}

function typesOf(schema: JsonObject): string[] | undefined {
  if (Array.isArray(schema.type)) {
    return schema.type;
  }
  const type = schemaType(schema);
  return type && schema.nullable === true ? [type, 'null'] : type ? [type] : undefined;
}

/** `undefined` stands for "anything". */
function isCompatible(
  oldValues: unknown[] | undefined,
  newValues: unknown[] | undefined,
  direction: Direction,
) {
  const [narrow, wide] = direction === 'request' ? [oldValues, newValues] : [newValues, oldValues];
  return (
    wide === undefined ||
    (narrow !== undefined &&
      narrow.every(
        (value) =>
          // Every integer is also a number.
          wide.includes(value) || (value === 'integer' && wide.includes('number')),
      ))
  );
}
