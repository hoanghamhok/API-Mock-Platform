import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User } from '@/types';

interface AuthState {
  user: User | null;
  token: string | null;
  setAuth: (token: string, user: User) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      setAuth: (token, user) => set({ token, user }),
      logout: () => set({ token: null, user: null }),
    }),
    { name: 'api-mock-auth' },
  ),
);

// Signing in or out in one tab applies to the others too.
window.addEventListener('storage', (event) => {
  if (event.key === useAuthStore.persist.getOptions().name) {
    void useAuthStore.persist.rehydrate();
  }
});
