import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { refreshSession } from '@/api/client';
import { LoadingState } from '@/components/states';
import { takeReturnTo } from '@/lib/session';

/** Google sends people back here. The server has already set the refresh cookie. */
export function AuthCallbackPage() {
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    void refreshSession().then((token) => {
      if (active) {
        navigate(token ? takeReturnTo() : '/auth/login?error=google', { replace: true });
      }
    });
    return () => {
      active = false;
    };
  }, [navigate]);

  return <LoadingState label="Signing in" />;
}
