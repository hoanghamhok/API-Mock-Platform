import { zodResolver } from '@hookform/resolvers/zod';
import { Chrome, Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { authApi } from '@/api/services';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthStore } from '@/stores/auth-store';
import { API_BASE_URL } from '@/api/client';
import { AuthLayout } from './auth-layout';

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

type LoginValues = z.infer<typeof schema>;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useAuthStore((state) => state.setAuth);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = await authApi.login(values);
      setAuth(result.accessToken, result.user);
      navigate((location.state as { from?: string } | null)?.from ?? '/dashboard', { replace: true });
    } catch {
      setError('root', { message: 'Email or password is incorrect.' });
    }
  });

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Access mocks, specs, and inspectors."
      switchLabel="Need an account?"
      switchTo="/auth/register"
    >
      <form className="space-y-4" onSubmit={onSubmit}>
        <div>
          <Input placeholder="Email" autoComplete="email" {...register('email')} />
          {errors.email ? <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p> : null}
        </div>
        <div>
          <Input type="password" placeholder="Password" autoComplete="current-password" {...register('password')} />
          {errors.password ? <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p> : null}
        </div>
        {errors.root ? <p className="text-sm text-rose-600">{errors.root.message}</p> : null}
        <Button className="w-full" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Sign in
        </Button>
      </form>
      <div className="my-4 h-px bg-border" />
      <Button variant="outline" className="w-full" onClick={() => window.location.assign(`${API_BASE_URL}/auth/google`)}>
        <Chrome className="h-4 w-4" />
        Continue with Google
      </Button>
      <Link className="sr-only" to="/dashboard">Dashboard</Link>
    </AuthLayout>
  );
}
