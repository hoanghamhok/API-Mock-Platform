import { useQuery } from '@tanstack/react-query';
import { Chrome } from 'lucide-react';
import { API_BASE_URL } from '@/api/client';
import { authApi } from '@/api/services';
import { rememberReturnTo } from '@/lib/session';
import { Button } from './ui/button';

/** Only shown when the server has a Google client id. */
export function GoogleButton({ returnTo }: { returnTo: string }) {
  const providers = useQuery({
    queryKey: ['auth-providers'],
    queryFn: authApi.providers,
    staleTime: Infinity,
  });

  if (!providers.data?.google) {
    return null;
  }

  return (
    <>
      <div className="my-4 h-px bg-border" />
      <Button
        variant="outline"
        className="w-full"
        onClick={() => {
          rememberReturnTo(returnTo);
          window.location.assign(`${API_BASE_URL}/auth/google`);
        }}
      >
        <Chrome className="h-4 w-4" />
        Continue with Google
      </Button>
    </>
  );
}
