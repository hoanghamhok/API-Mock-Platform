import { asRecord } from './json';

/** Finds the JSON entry in the `content` of a request or response. */
export function pickJsonMedia(content: unknown) {
  const entries = Object.entries(asRecord(content) ?? {});
  const match =
    entries.find(([type]) => /^application\/json\b/.test(type)) ??
    entries.find(([type]) => /^application\/[\w.-]+\+json$/.test(type)) ??
    entries.find(([type]) => type === '*/*');

  return {
    contentType: match?.[0].endsWith('+json') ? match[0] : 'application/json',
    media: asRecord(match?.[1]),
  };
}
