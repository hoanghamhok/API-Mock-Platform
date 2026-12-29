import axios, { isAxiosError } from 'axios';
import { endSession } from '@/lib/session';
import { useAuthStore } from '@/stores/auth-store';
import type { User } from '@/types';

export const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

let refreshing: Promise<string | null> | null = null;

/**
 * Exchanges the refresh cookie for a new access token, or returns null. Everyone who asks at the
 * same time shares one request, because the server replaces the cookie on every call.
 */
export function refreshSession() {
  refreshing ??= axios
    .post<{ accessToken: string; user: User }>(`${API_BASE_URL}/auth/refresh`, undefined, {
      withCredentials: true,
    })
    .then(({ data }) => {
      useAuthStore.getState().setAuth(data.accessToken, data.user);
      return data.accessToken;
    })
    .catch((error) => {
      // When the server is only unreachable the session may still be good.
      if (error.response?.status === 401) {
        endSession();
      }
      return null;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(undefined, async (error) => {
  const original = error.config;
  // Without a token this is a failed sign-in, not an expired session.
  const isExpired = error.response?.status === 401 && original?.headers?.Authorization;
  if (isExpired && !original._retry) {
    original._retry = true;
    if (await refreshSession()) {
      return api(original);
    }
  }
  return Promise.reject(error);
});

/** What to tell the user: the reason the server gave, when there is one. */
export function errorMessage(error: unknown, fallback = 'Something went wrong.') {
  if (!isAxiosError(error)) {
    return error instanceof Error ? error.message : fallback;
  }
  if (!error.response) {
    return 'The server cannot be reached.';
  }
  if (error.response.status === 429) {
    return 'Too many attempts. Wait a minute and try again.';
  }
  const message = error.response.data?.message;
  return Array.isArray(message) ? message.join('. ') : typeof message === 'string' ? message : fallback;
}
