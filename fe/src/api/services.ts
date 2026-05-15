import { api } from './client';
import type {
  AnalyticsSummary,
  ApiSpec,
  Change,
  Endpoint,
  Project,
  RequestLog,
  TestCase,
  User,
  Workspace,
} from '@/types';

export const authApi = {
  login: async (payload: { email: string; password: string }) => {
    const { data } = await api.post<{ accessToken: string; user: User }>('/auth/login', payload);
    return data;
  },
  register: async (payload: { email: string; name: string; password: string }) => {
    const { data } = await api.post<{ accessToken: string; user: User }>('/auth/register', payload);
    return data;
  },
  me: async () => {
    const { data } = await api.get<User>('/auth/me');
    return data;
  },
};

export const workspaceApi = {
  list: async () => (await api.get<Workspace[]>('/workspaces')).data,
  get: async (workspaceRef: string) => (await api.get<Workspace>(`/workspaces/${workspaceRef}`)).data,
  create: async (payload: { name: string; slug?: string; description?: string }) =>
    (await api.post<Workspace>('/workspaces', payload)).data,
  stats: async () =>
    (await api.get<{ totalProjects: number; totalRequestsToday: number; recentActivity: string[] }>(
      '/workspaces/stats',
    )).data,
  projects: async (slug: string) =>
    (await api.get<Project[]>(`/workspaces/${slug}/projects`)).data,
  createProject: async (slug: string, payload: { name: string; description?: string }) =>
    (await api.post<Project>(`/workspaces/${slug}/projects`, payload)).data,
  invite: async (slug: string, payload: { email: string }) =>
    (await api.post<{ token: string }>(`/workspaces/${slug}/invites`, payload)).data,
  acceptInvite: async (token: string) =>
    (await api.post<Workspace>('/workspaces/invites/accept', { token })).data,
};

export const projectApi = {
  get: async (id: string) => (await api.get<Project>(`/projects/${id}`)).data,
  spec: async (id: string) => (await api.get<ApiSpec>(`/projects/${id}/spec`)).data,
  endpoints: async (id: string) => (await api.get<Endpoint[]>(`/projects/${id}/endpoints`)).data,
  updateSpec: async (id: string, payload: { document: unknown; format: 'json' | 'yaml' }) =>
    (await api.put<ApiSpec>(`/projects/${id}/spec`, payload)).data,
  testCases: async (id: string) => (await api.get<TestCase[]>(`/projects/${id}/test-cases`)).data,
  logs: async (id: string, params?: Record<string, string>) =>
    (await api.get<RequestLog[]>(`/projects/${id}/logs`, { params })).data,
  analytics: async (id: string) =>
    (await api.get<AnalyticsSummary>(`/projects/${id}/analytics`)).data,
};

export const aiApi = {
  generateTests: async (endpointId: string) =>
    (await api.post<{ jobId: string; status: string }>(`/ai/generate-tests/${endpointId}`)).data,
  jobStatus: async (jobId: string) => (await api.get(`/ai/job-status/${jobId}`)).data,
  detectChanges: async (projectId: string, payload?: { oldSpecId?: string; newSpecId?: string }) =>
    (await api.post<{ changes: Change[]; severity: string; summary: unknown }>(
      `/ai/detect-changes/${projectId}`,
      payload ?? {},
    )).data,
};
