import { asRecord, JsonObject } from './json';
import { lookupRef } from './refs';

const MAX_NODES = 5_000;

const stringByFormat: Record<string, string> = {
  byte: 'c3RyaW5n',
  date: '2026-01-15',
  'date-time': '2026-01-15T09:30:00Z',
  email: 'user@example.com',
  hostname: 'example.com',
  ipv4: '192.0.2.1',
  ipv6: '2001:db8::1',
  time: '09:30:00Z',
  uri: 'https://example.com',
  url: 'https://example.com',
  uuid: '7f1b0f7c-1f4d-4e8d-9f3a-1d1a6c7d8e9f',
};

/**
 * Builds one example value from a schema. The same schema always gives the same value,
 * so a mock endpoint answers identically every time.
 */
export function sampleFromSchema(
  schema: unknown,
  document: JsonObject,
  direction: 'request' | 'response' = 'response',
): unknown {
  // Fields the other side owns: a client never sends an id the server creates,
  // and a server never sends a password back.
  const hidden = direction === 'request' ? 'readOnly' : 'writeOnly';
  let nodes = 0;

  const visit = (input: unknown, openRefs: string[]): unknown => {
    nodes += 1;
    const node = asRecord(input);
    // Schemas that reuse each other can describe millions of values in a few lines.
    if (!node || nodes > MAX_NODES) {
      return undefined;
    }

    if (typeof node.$ref === 'string') {
      // A schema that contains itself (a tree, for example) would never end.
      return openRefs.includes(node.$ref)
        ? undefined
        : visit(lookupRef(node.$ref, document), [...openRefs, node.$ref]);
    }

    const given = [node.example, node.default, node.const, first(node.examples), first(node.enum)];
    const value = given.find((candidate) => candidate !== undefined);
    if (value !== undefined) {
      return value;
    }

    const parts = [...list(node.allOf), ...option(node.oneOf), ...option(node.anyOf)];
    if (parts.length) {
      if (node.properties) {
        parts.push({ type: 'object', properties: node.properties });
      }
      const samples = parts.map((part) => visit(part, openRefs));
      const objects = samples.filter((sample) => asRecord(sample));
      return objects.length
        ? Object.assign({}, ...objects)
        : samples.find((sample) => sample !== undefined);
    }

    switch (schemaType(node)) {
      case 'object':
        return sampleObject(node, openRefs);
      case 'array': {
        const item = visit(node.items, openRefs);
        const length = Math.min(Math.max(Number(node.minItems) || 1, 1), 10);
        return item === undefined ? [] : Array.from({ length }, () => item);
      }
      case 'integer':
      case 'number':
        return sampleNumber(node);
      case 'boolean':
        return true;
      case 'null':
        return null;
      case 'string':
        return sampleString(node);
      default:
        return {};
    }
  };

  const sampleObject = (node: JsonObject, openRefs: string[]) => {
    const sample: JsonObject = {};
    for (const [key, property] of Object.entries(asRecord(node.properties) ?? {})) {
      if (asRecord(property)?.[hidden] === true) {
        continue;
      }
      const value = visit(property, openRefs);
      if (value !== undefined) {
        sample[key] = value;
      }
    }
    if (!node.properties && asRecord(node.additionalProperties)) {
      sample.key = visit(node.additionalProperties, openRefs);
    }
    return sample;
  };

  return visit(schema, []) ?? null;
}

export function schemaType(schema: JsonObject): string | undefined {
  // OpenAPI 3.1 writes a nullable string as `type: [string, null]`.
  const type = Array.isArray(schema.type)
    ? schema.type.find((item) => item !== 'null')
    : schema.type;
  if (typeof type === 'string') {
    return type;
  }
  return schema.properties ? 'object' : schema.items ? 'array' : undefined;
}

function sampleNumber(schema: JsonObject) {
  let value = 1;
  if (typeof schema.exclusiveMinimum === 'number') {
    value = schema.exclusiveMinimum + 1;
  } else if (typeof schema.minimum === 'number') {
    value = schema.exclusiveMinimum === true ? schema.minimum + 1 : schema.minimum;
  }
  return typeof schema.maximum === 'number' ? Math.min(value, schema.maximum) : value;
}

function sampleString(schema: JsonObject) {
  const value = stringByFormat[String(schema.format)] ?? 'string';
  const minLength = Math.min(Number(schema.minLength) || 0, 1_000);
  const maxLength = typeof schema.maxLength === 'number' ? schema.maxLength : undefined;
  return value.padEnd(minLength, 'x').slice(0, maxLength);
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? [...value] : [];
}

function first(value: unknown) {
  return list(value)[0];
}

/** The first alternative that is not just `null`. */
function option(value: unknown) {
  return list(value)
    .filter((item) => asRecord(item)?.type !== 'null')
    .slice(0, 1);
}
