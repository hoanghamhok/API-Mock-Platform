import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { errorMessage } from '@/api/client';
import { authApi } from '@/api/services';
import { GoogleButton } from '@/components/google-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthStore } from '@/stores/auth-store';
import { AuthLayout } from './auth-layout';

const schema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
});

type RegisterValues = z.infer<typeof schema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const returnTo = (useLocation().state as { from?: string } | null)?.from ?? '/dashboard';
  const setAuth = useAuthStore((state) => state.setAuth);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = await authApi.register(values);
      setAuth(result.accessToken, result.user);
      navigate(returnTo, { replace: true });
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <AuthLayout
      title="Create account"
      subtitle="Start testing APIs with mocked contracts."
      switchLabel="Already have an account?"
      switchTo="/auth/login"
    >
      <form className="space-y-4" onSubmit={onSubmit}>
        <div>
          <Input placeholder="Full name" autoComplete="name" {...register('name')} />
          {errors.name ? <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p> : null}
        </div>
        <div>
          <Input placeholder="Email" autoComplete="email" {...register('email')} />
          {errors.email ? <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p> : null}
        </div>
        <div>
          <Input type="password" placeholder="Password" autoComplete="new-password" {...register('password')} />
          {errors.password ? <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p> : null}
        </div>
        {errors.root ? <p className="text-sm text-rose-600">{errors.root.message}</p> : null}
        <Button className="w-full" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Register
        </Button>
      </form>
      <GoogleButton returnTo={returnTo} />
    </AuthLayout>
  );
}
