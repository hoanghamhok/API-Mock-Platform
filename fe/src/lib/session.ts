import { queryClient } from './query-client';
import { useAuthStore } from '@/stores/auth-store';

/** Forgets everything about the user, so the next one on this computer does not see it. */
export function endSession() {
  useAuthStore.getState().logout();
  queryClient.clear();
}

const RETURN_TO = 'api-mock-return-to';

/** Google sign-in leaves this site and comes back, so the page to return to is kept here. */
export function rememberReturnTo(path: string) {
  sessionStorage.setItem(RETURN_TO, path);
}

export function takeReturnTo() {
  const path = sessionStorage.getItem(RETURN_TO);
  sessionStorage.removeItem(RETURN_TO);
  return path ?? '/dashboard';
}
