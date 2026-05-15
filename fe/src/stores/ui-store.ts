import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ToastType = 'success' | 'error' | 'info';

export interface Toast {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
}

interface UiState {
  darkMode: boolean;
  commandPaletteOpen: boolean;
  toasts: Toast[];
  toggleDarkMode: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  toast: (toast: Omit<Toast, 'id'>) => void;
  dismissToast: (id: string) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      darkMode: false,
      commandPaletteOpen: false,
      toasts: [],
      toggleDarkMode: () => set((state) => ({ darkMode: !state.darkMode })),
      setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
      toast: (toast) =>
        set((state) => ({
          toasts: [...state.toasts, { ...toast, id: crypto.randomUUID() }].slice(-5),
        })),
      dismissToast: (id) =>
        set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
    }),
    { name: 'api-mock-ui', partialize: (state) => ({ darkMode: state.darkMode }) },
  ),
);
