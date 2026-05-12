export type JsonObject = Record<string, unknown>;

export interface JSONSchema extends JsonObject {
  type?: string | string[];
  format?: string;
  properties?: Record<string, JSONSchema>;
  items?: JSONSchema | JSONSchema[];
  required?: string[];
  enum?: unknown[];
  example?: unknown;
  default?: unknown;
  $ref?: string;
  $defs?: Record<string, JSONSchema>;
  definitions?: Record<string, JSONSchema>;
  oneOf?: JSONSchema[];
  anyOf?: JSONSchema[];
  allOf?: JSONSchema[];
}

export type TestCaseKind = 'happy_path' | 'edge_case' | 'error_case';

export interface TestCase {
  title: string;
  description: string;
  kind: TestCaseKind;
  method: string;
  path: string;
  request: JsonObject;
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
  requestedById?: string | null;
}
