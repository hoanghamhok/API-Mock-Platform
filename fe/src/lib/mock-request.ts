import { API_BASE_URL } from '@/api/client';
import type { Endpoint } from '@/types';

/** A URL that can be opened as it is: every path parameter is filled in with 1. */
export function mockUrl(projectId: string, endpoint?: Endpoint) {
  const path = (endpoint?.path ?? '').replace(/\{[^}]+\}/g, '1');
  return `${API_BASE_URL}/mock/${projectId}${path}`;
}

export function curlCommand(projectId: string, endpoint?: Endpoint, scenario?: string) {
  const parts = [`curl -i -X ${endpoint?.method ?? 'GET'} ${quote(mockUrl(projectId, endpoint))}`];
  if (scenario) {
    parts.push(`-H ${quote(`X-Mock-Scenario: ${scenario}`)}`);
  }
  if (endpoint?.requestExample != null) {
    parts.push(`-H ${quote('Content-Type: application/json')}`);
    parts.push(`-d ${quote(JSON.stringify(endpoint.requestExample))}`);
  }
  return parts.join(' ');
}

function quote(value: string) {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}
