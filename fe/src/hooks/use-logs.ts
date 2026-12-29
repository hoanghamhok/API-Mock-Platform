import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { API_BASE_URL, refreshSession } from '@/api/client';
import { projectApi } from '@/api/services';
import { useAuthStore } from '@/stores/auth-store';
import type { LogFilters, RequestLog } from '@/types';

const MAX_LOGS = 500;

/** The latest request logs, kept up to date over a WebSocket. */
export function useLogs(projectId: string, filters: LogFilters) {
  const queryClient = useQueryClient();
  const [isLive, setIsLive] = useState(false);

  const query = useQuery({
    queryKey: ['logs', projectId, filters],
    queryFn: () => projectApi.logs(projectId, filters),
    placeholderData: keepPreviousData,
    // Nothing updates this list while the page is closed.
    staleTime: 0,
  });

  useEffect(() => {
    let hasRefreshed = false;
    const socket = io(`${API_BASE_URL}/logs`, {
      transports: ['websocket'],
      // Called on every attempt, so a reconnect uses the current token.
      auth: (send) => send({ token: useAuthStore.getState().token }),
    });

    socket.on('connect', () => socket.emit('join-project', { projectId }));
    socket.on('project-joined', () => {
      hasRefreshed = false;
      setIsLive(true);
      // Load what happened before we joined, or while the connection was down.
      void queryClient.invalidateQueries({ queryKey: ['logs', projectId] });
    });
    socket.on('disconnect', () => setIsLive(false));
    socket.on('connect_error', async (error) => {
      setIsLive(false);
      // Socket.IO retries network errors by itself. An expired token needs our help, once.
      if (error.message === 'unauthorized' && !hasRefreshed) {
        hasRefreshed = true;
        if (await refreshSession()) {
          socket.connect();
        }
      }
    });
    socket.on('request-log', (log: RequestLog) => {
      const lists = queryClient.getQueriesData<RequestLog[]>({ queryKey: ['logs', projectId] });
      for (const [key, logs] of lists) {
        if (logs && matches(log, key[2] as LogFilters)) {
          queryClient.setQueryData(key, [log, ...logs].slice(0, MAX_LOGS));
        }
      }
    });

    return () => {
      hasRefreshed = true;
      socket.disconnect();
    };
  }, [projectId, queryClient]);

  return { ...query, isLive };
}

/** The same rules as the server uses for the stored logs. */
function matches(log: RequestLog, { endpoint, method, status }: LogFilters) {
  return (
    log.path.toLowerCase().includes(endpoint.toLowerCase()) &&
    (!method || log.method === method) &&
    String(log.responseStatusCode).startsWith(status)
  );
}
