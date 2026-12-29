import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { errorMessage } from '@/api/client';
import { authApi } from '@/api/services';
import { GoogleButton } from '@/components/google-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthStore } from '@/stores/auth-store';
import { AuthLayout } from './auth-layout';

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

type LoginValues = z.infer<typeof schema>;

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = (useLocation().state as { from?: string } | null)?.from ?? '/dashboard';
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
      navigate(returnTo, { replace: true });
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Access mocks, specs, and inspectors."
      switchLabel="Need an account?"
      switchTo="/auth/register"
    >
      {searchParams.get('error') === 'google' ? (
        <p className="mb-4 text-sm text-rose-600">Google sign-in did not work. Please try again.</p>
      ) : null}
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
      <GoogleButton returnTo={returnTo} />
    </AuthLayout>
  );
}
