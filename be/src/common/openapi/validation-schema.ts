import { BadRequestException } from '@nestjs/common';
import { asRecord, JsonObject } from './json';
import { lookupRef } from './refs';

const childSchemas = new Set([
  'additionalProperties',
  'allOf',
  'anyOf',
  'contains',
  'else',
  'if',
  'items',
  'not',
  'oneOf',
  'prefixItems',
  'propertyNames',
  'then',
]);
const childSchemaMaps = new Set(['patternProperties', 'properties']);

/**
 * Turns a request schema from an OpenAPI document into a JSON Schema that Ajv can compile on
 * its own. Every schema it refers to is copied into `definitions`, so the stored route does not
 * need the original document, and a schema may still refer to itself.
 */
export function toValidationSchema(schema: unknown, document: JsonObject): JsonObject | null {
  const names = new Map<string, string>();
  const definitions: JsonObject = {};

  const define = (ref: string) => {
    const known = names.get(ref);
    if (known) {
      return known;
    }

    const target = lookupRef(ref, document);
    if (target === undefined) {
      throw new BadRequestException(`Cannot find "${ref}" in the document`);
    }

    const label = ref.slice(ref.lastIndexOf('/') + 1).replace(/[^\w-]/g, '_');
    const name = `${label}_${names.size + 1}`;
    names.set(ref, name);
    definitions[name] = convert(target);
    return name;
  };

  const convert = (input: unknown): unknown => {
    if (Array.isArray(input)) {
      return input.map(convert);
    }
    const node = asRecord(input);
    if (!node) {
      return input;
    }
    if (typeof node.$ref === 'string') {
      return { $ref: `#/definitions/${define(node.$ref)}` };
    }

    const output: JsonObject = {};
    for (const [key, value] of Object.entries(node)) {
      const children = childSchemaMaps.has(key) ? asRecord(value) : null;
      if (key === '$id' || key === '$schema') {
        continue;
      } else if (childSchemas.has(key)) {
        output[key] = convert(value);
      } else if (children) {
        output[key] = Object.fromEntries(
          Object.entries(children).map(([name, child]) => [name, convert(child)]),
        );
      } else {
        output[key] = value;
      }
    }
    return translateOpenApiKeywords(output);
  };

  const root = asRecord(convert(schema));
  return root && Object.keys(definitions).length ? { ...root, definitions } : root;
}

/** OpenAPI 3.0 has a few keywords that JSON Schema spells differently. */
function translateOpenApiKeywords({ nullable, ...schema }: JsonObject): JsonObject {
  for (const [limit, exclusive] of [
    ['minimum', 'exclusiveMinimum'],
    ['maximum', 'exclusiveMaximum'],
  ]) {
    if (schema[exclusive] === true) {
      schema[exclusive] = schema[limit];
      delete schema[limit];
    } else if (schema[exclusive] === false) {
      delete schema[exclusive];
    }
  }

  const properties = asRecord(schema.properties);
  if (properties && Array.isArray(schema.required)) {
    // The server creates readOnly fields, so a request may leave them out.
    schema.required = schema.required.filter(
      (name) => asRecord(properties[String(name)])?.readOnly !== true,
    );
  }

  if (nullable !== true) {
    return schema;
  }
  return typeof schema.type === 'string'
    ? { ...schema, type: [schema.type, 'null'] }
    : { anyOf: [schema, { type: 'null' }] };
}
