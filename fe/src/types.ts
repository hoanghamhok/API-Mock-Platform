export interface User {
  id: string;
  email: string;
  name: string;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  role?: WorkspaceRole;
  projectsCount?: number;
}

export type WorkspaceRole = 'owner' | 'admin' | 'member' | 'viewer';

export interface Project {
  id: string;
  name: string;
  slug?: string;
  workspaceId?: string;
  description?: string | null;
  createdAt?: string;
  role?: WorkspaceRole;
}

export interface Endpoint {
  id: string;
  method: string;
  path: string;
  statusCode?: number;
  requestSchema?: Record<string, unknown> | null;
  responseBody?: unknown;
}

export interface ApiSpec {
  id: string;
  projectId: string;
  name: string;
  version: string;
  format: 'json' | 'yaml';
  document: Record<string, unknown>;
  isActive?: boolean;
  createdAt?: string;
}

export interface TestCase {
  id?: string;
  title: string;
  description: string;
  kind?: 'happy_path' | 'edge_case' | 'error_case';
  method: string;
  path: string;
  request: Record<string, unknown>;
  expectedResponse: Record<string, unknown>;
}

export interface Change {
  type: 'breaking' | 'non-breaking' | 'addition';
  severity: 'low' | 'medium' | 'high' | 'critical';
  location: string;
  description: string;
}

export interface RequestLog {
  id?: string;
  projectId: string;
  routeId?: string | null;
  method: string;
  path: string;
  query?: Record<string, unknown>;
  requestHeaders?: Record<string, unknown>;
  requestBody?: unknown;
  responseStatusCode: number;
  responseBody?: unknown;
  durationMs?: number;
  createdAt: string;
}

export interface AnalyticsSummary {
  requestsByEndpoint: Array<{ endpoint: string; count: number }>;
  requestsOverTime: Array<{ time: string; count: number }>;
  statusDistribution: Array<{ status: string; count: number }>;
  slowestEndpoints: Array<{ endpoint: string; avgResponseTime: number; requests: number }>;
}
