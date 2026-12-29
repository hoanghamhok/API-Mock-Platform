import { api } from './client';
import type {
  AiJob,
  AnalyticsSummary,
  ApiSpec,
  ChangeReport,
  Endpoint,
  LogFilters,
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
  logout: async () => {
    await api.post('/auth/logout');
  },
  providers: async () => (await api.get<{ google: boolean }>('/auth/providers')).data,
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
  uploadSpec: async (id: string, file: File) =>
    (await api.postForm<ApiSpec>(`/projects/${id}/spec/upload`, { file })).data,
  testCases: async (id: string) => (await api.get<TestCase[]>(`/projects/${id}/test-cases`)).data,
  logs: async (id: string, params: LogFilters) =>
    (await api.get<RequestLog[]>(`/projects/${id}/logs`, { params })).data,
  analytics: async (id: string) =>
    (await api.get<AnalyticsSummary>(`/projects/${id}/analytics`)).data,
};

export const aiApi = {
  generateTests: async (endpointId: string) =>
    (await api.post<{ jobId: string; status: string }>(`/ai/generate-tests/${endpointId}`)).data,
  /** Resolves when the job is done and throws when it failed. */
  waitForJob: async (jobId: string) => {
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const { data: job } = await api.get<AiJob>(`/ai/job-status/${jobId}`);
      if (job.status === 'completed') {
        return;
      }
      if (job.status === 'failed') {
        throw new Error(job.failedReason ?? 'The job failed.');
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    throw new Error('This takes longer than usual. Reload the page in a few minutes.');
  },
  detectChanges: async (projectId: string, payload?: { oldSpecId?: string; newSpecId?: string }) =>
    (await api.post<ChangeReport>(`/ai/detect-changes/${projectId}`, payload ?? {})).data,
};
