import { useQuery } from '@tanstack/react-query';
import { projectApi } from '@/api/services';

export function useEndpoints(projectId?: string) {
  return useQuery({
    queryKey: ['endpoints', projectId],
    queryFn: () => projectApi.endpoints(projectId!),
    enabled: Boolean(projectId),
  });
}
