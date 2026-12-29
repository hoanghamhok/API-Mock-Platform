import YAML from 'yaml';
import type { ApiSpec } from '@/types';

type SpecFormat = ApiSpec['format'];

export function formatSpec(document: unknown, format: SpecFormat) {
  return format === 'yaml' ? YAML.stringify(document) : JSON.stringify(document, null, 2);
}

export function parseSpec(text: string, format: SpecFormat): unknown {
  return format === 'yaml' ? YAML.parse(text) : JSON.parse(text);
}

/** Why the text cannot be read, or null when it can. */
export function findSpecError(text: string, format: SpecFormat) {
  try {
    parseSpec(text, format);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : 'Invalid spec';
  }
}
