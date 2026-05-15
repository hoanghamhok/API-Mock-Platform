import { create } from 'zustand';
import type { Endpoint, Project } from '@/types';

interface ProjectState {
  currentProject: Project | null;
  endpoints: Endpoint[];
  setCurrentProject: (project: Project | null) => void;
  setEndpoints: (endpoints: Endpoint[]) => void;
}

export const useProjectStore = create<ProjectState>((set) => ({
  currentProject: null,
  endpoints: [],
  setCurrentProject: (currentProject) => set({ currentProject }),
  setEndpoints: (endpoints) => set({ endpoints }),
}));
