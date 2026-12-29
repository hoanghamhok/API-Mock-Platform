import { asRecord, JsonObject } from './json';

/** Follows `$ref` until it reaches a real object. Only references inside the same document work. */
export function resolveRef(value: unknown, document: JsonObject): JsonObject | null {
  let current = asRecord(value);
  for (let hops = 0; typeof current?.$ref === 'string'; hops += 1) {
    if (hops === 20) {
      return null;
    }
    current = asRecord(lookupRef(current.$ref, document));
  }
  return current;
}

/** Reads a JSON Pointer such as `#/components/schemas/Pet`. */
export function lookupRef(ref: string, document: JsonObject): unknown {
  if (!ref.startsWith('#/')) {
    return undefined;
  }

  return ref
    .slice(2)
    .split('/')
    .map((part) => decode(part).replaceAll('~1', '/').replaceAll('~0', '~'))
    .reduce<unknown>(
      (node, key) =>
        typeof node === 'object' && node !== null && Object.hasOwn(node, key)
          ? (node as JsonObject)[key]
          : undefined,
      document,
    );
}

function decode(part: string) {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}
