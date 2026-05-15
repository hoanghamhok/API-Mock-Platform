import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from '@/api/client';
import { projectApi } from '@/api/services';
import { useLogStore } from '@/stores/log-store';
import type { RequestLog } from '@/types';

export function useLogs(projectId?: string, filters?: Record<string, string>) {
  const setLogs = useLogStore((state) => state.setLogs);
  const addLog = useLogStore((state) => state.addLog);

  const query = useQuery({
    queryKey: ['logs', projectId, filters],
    queryFn: async () => {
      const logs = await projectApi.logs(projectId!, filters);
      setLogs(logs);
      return logs;
    },
    enabled: Boolean(projectId),
  });

  useEffect(() => {
    if (!projectId) {
      return undefined;
    }

    const socket: Socket = io(`${API_BASE_URL}/logs`, {
      transports: ['websocket'],
      withCredentials: true,
    });

    socket.emit('join-project', { projectId });
    socket.on('new-request', (log: RequestLog) => addLog(log));
    socket.on('request-log', (log: RequestLog) => addLog(log));

    return () => {
      socket.disconnect();
    };
  }, [addLog, projectId]);

  return query;
}
