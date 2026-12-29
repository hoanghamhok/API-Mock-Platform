import { JsonObject } from '../../common/openapi/json';

export type TestCaseKind = 'happy_path' | 'edge_case' | 'error_case';

export interface TestCase {
  title: string;
  description: string;
  kind: TestCaseKind;
  /** What to send. Every part is optional: `{ headers, query, body }`. */
  request: JsonObject;
  /** `{ statusCode, body }` */
  expectedResponse: JsonObject;
}

export type ChangeType = 'breaking' | 'non-breaking' | 'addition';
export type ChangeSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface Change {
  type: ChangeType;
  severity: ChangeSeverity;
  location: string;
  description: string;
}

export interface GenerateTestCasesJob {
  endpointId: string;
  projectId: string;
  requestedById: string;
}

/** Stored in the `model` column when no language model was involved. */
export const BUILT_IN_MODEL = 'built-in';
