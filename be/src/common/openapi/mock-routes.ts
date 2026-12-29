import { BadRequestException } from '@nestjs/common';
import { HttpMethod } from '../../database/entities/http-method.enum';
import { asRecord, JsonObject } from './json';
import { pickJsonMedia } from './media';
import { resolveRef } from './refs';
import { sampleFromSchema } from './sample';
import { toValidationSchema } from './validation-schema';

export interface MockResponseDefinition {
  name: string;
  statusCode: number;
  responseHeaders: Record<string, string>;
  responseBody: unknown;
}

export interface MockRouteDefinition extends Omit<MockResponseDefinition, 'name'> {
  method: HttpMethod;
  path: string;
  requestSchema: JsonObject | null;
  /** Every documented response and named example, selected with the X-Mock-Scenario header. */
  scenarios: MockResponseDefinition[];
}

export function assertOpenApiDocument(value: unknown): asserts value is JsonObject {
  const document = asRecord(value);
  // YAML reads `openapi: 3.0` as a number.
  if (!/^3(\.|$)/.test(String(document?.openapi))) {
    throw new BadRequestException(
      'Only OpenAPI 3 documents are supported: "openapi: 3.x.x" is missing',
    );
  }
  if (!asRecord(document?.paths)) {
    throw new BadRequestException('The OpenAPI document has no "paths" object');
  }
}

export function buildMockRoutes(document: JsonObject): MockRouteDefinition[] {
  return Object.entries(asRecord(document.paths) ?? {}).flatMap(([path, value]) => {
    if (!path.startsWith('/')) {
      return []; // "x-..." keys are extensions
    }
    if (path.length > 600) {
      throw new BadRequestException(`Path is longer than 600 characters: ${path.slice(0, 60)}...`);
    }

    const pathItem = resolveRef(value, document) ?? {};
    return Object.values(HttpMethod).flatMap((method) => {
      const operation = asRecord(pathItem[method.toLowerCase()]);
      return operation ? [buildRoute(method, path, operation, document)] : [];
    });
  });
}

function buildRoute(
  method: HttpMethod,
  path: string,
  operation: JsonObject,
  document: JsonObject,
): MockRouteDefinition {
  const responses = readResponses(operation, document);
  const main = responses.find(({ statusCode }) => statusCode < 300) ??
    responses[0] ?? {
      statusCode: 200,
      responseHeaders: { 'content-type': 'application/json' },
      responseBody: {},
    };

  return {
    method,
    path,
    requestSchema: readRequestSchema(operation, document),
    statusCode: main.statusCode,
    responseHeaders: main.responseHeaders,
    responseBody: main.responseBody,
    scenarios: responses.filter(
      ({ name }, index) =>
        name.length <= 120 && responses.findIndex((response) => response.name === name) === index,
    ),
  };
}

function readRequestSchema(operation: JsonObject, document: JsonObject) {
  const requestBody = resolveRef(operation.requestBody, document);
  const { media } = pickJsonMedia(requestBody?.content);
  return media?.schema ? toValidationSchema(media.schema, document) : null;
}

function readResponses(operation: JsonObject, document: JsonObject): MockResponseDefinition[] {
  const responses = asRecord(operation.responses) ?? {};
  // "default" usually documents the error case, unless it is all the spec has.
  const defaultStatus = Object.keys(responses).some((key) => key.startsWith('2')) ? 500 : 200;

  return Object.entries(responses).flatMap(([key, value]) => {
    const statusCode = key === 'default' ? defaultStatus : toStatusCode(key);
    const response = resolveRef(value, document);
    if (!statusCode || !response) {
      return [];
    }

    const { contentType, media } = pickJsonMedia(response.content);
    const base = { statusCode, responseHeaders: { 'content-type': contentType } };
    const examples = Object.entries(asRecord(media?.examples) ?? {}).map(([name, example]) => ({
      ...base,
      name,
      responseBody: resolveRef(example, document)?.value ?? null,
    }));

    let responseBody: unknown = {};
    if (media?.example !== undefined) {
      responseBody = media.example;
    } else if (examples.length) {
      responseBody = examples[0].responseBody;
    } else if (media?.schema) {
      responseBody = sampleFromSchema(media.schema, document);
    }
    return [{ ...base, name: key, responseBody }, ...examples];
  });
}

/** "404" is 404 and "4XX" is 400. 1xx is left out because it cannot be a final response. */
function toStatusCode(key: string) {
  if (/^[2-5]\d\d$/.test(key)) {
    return Number(key);
  }
  return /^[2-5]XX$/i.test(key) ? Number(key[0]) * 100 : null;
}
