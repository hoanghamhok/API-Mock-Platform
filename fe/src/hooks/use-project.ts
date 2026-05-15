import { useQuery } from '@tanstack/react-query';
import { projectApi } from '@/api/services';
import { useProjectStore } from '@/stores/project-store';

export function useProject(projectId?: string) {
  const setCurrentProject = useProjectStore((state) => state.setCurrentProject);
  return useQuery({
    queryKey: ['project', projectId],
    queryFn: async () => {
      const project = await projectApi.get(projectId!);
      setCurrentProject(project);
      return project;
    },
    enabled: Boolean(projectId),
  });
}
