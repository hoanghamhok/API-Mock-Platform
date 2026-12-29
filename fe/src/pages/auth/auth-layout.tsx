import { Link, useLocation } from 'react-router-dom';
import { Box } from 'lucide-react';

export function AuthLayout({
  title,
  subtitle,
  switchLabel,
  switchTo,
  children,
}: {
  title: string;
  subtitle: string;
  switchLabel: string;
  switchTo: string;
  children: React.ReactNode;
}) {
  // Keeps the page to return to, for example an invite link, when switching between the forms.
  const { state } = useLocation();

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4">
      <div className="w-full max-w-md rounded-lg border bg-card p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Box className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-semibold">{title}</h1>
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        {children}
        <p className="mt-5 text-center text-sm text-muted-foreground">
          {switchLabel}{' '}
          <Link className="font-medium text-primary hover:underline" to={switchTo} state={state}>
            Continue
          </Link>
        </p>
      </div>
    </main>
  );
}
