import { create } from 'zustand';
import type { RequestLog } from '@/types';

interface LogState {
  logs: RequestLog[];
  setLogs: (logs: RequestLog[]) => void;
  addLog: (log: RequestLog) => void;
  clearLogs: () => void;
}

export const useLogStore = create<LogState>((set) => ({
  logs: [],
  setLogs: (logs) => set({ logs }),
  addLog: (log) =>
    set((state) => ({
      logs: [log, ...state.logs].slice(0, 500),
    })),
  clearLogs: () => set({ logs: [] }),
}));
