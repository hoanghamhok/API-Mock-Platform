import { zodResolver } from '@hookform/resolvers/zod';
import { Chrome, Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { API_BASE_URL } from '@/api/client';
import { authApi } from '@/api/services';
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
      navigate('/dashboard', { replace: true });
    } catch {
      setError('root', { message: 'Could not create account. Try another email.' });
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
      <div className="my-4 h-px bg-border" />
      <Button variant="outline" className="w-full" onClick={() => window.location.assign(`${API_BASE_URL}/auth/google`)}>
        <Chrome className="h-4 w-4" />
        Continue with Google
      </Button>
    </AuthLayout>
  );
}
