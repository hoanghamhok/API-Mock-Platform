import { useQuery } from '@tanstack/react-query';
import { projectApi } from '@/api/services';
import { useProjectStore } from '@/stores/project-store';

export function useEndpoints(projectId?: string) {
  const setEndpoints = useProjectStore((state) => state.setEndpoints);
  return useQuery({
    queryKey: ['endpoints', projectId],
    queryFn: async () => {
      const endpoints = await projectApi.endpoints(projectId!);
      setEndpoints(endpoints);
      return endpoints;
    },
    enabled: Boolean(projectId),
  });
}
