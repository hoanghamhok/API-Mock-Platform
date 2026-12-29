import { useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, MailCheck, TriangleAlert } from 'lucide-react';
import { errorMessage } from '@/api/client';
import { workspaceApi } from '@/api/services';
import { Button } from '@/components/ui/button';
import { useUiStore } from '@/stores/ui-store';

export function InviteAcceptPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useUiStore((state) => state.toast);
  const token = useMemo(() => searchParams.get('token')?.trim() ?? '', [searchParams]);
  const mutation = useMutation({
    mutationFn: () => workspaceApi.acceptInvite(token),
    onSuccess: async (workspace) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['workspaces'] }),
        queryClient.invalidateQueries({ queryKey: ['workspace-stats'] }),
      ]);
      toast({ type: 'success', title: 'Invite accepted' });
      navigate(`/workspace/${workspace.slug}/projects`, { replace: true });
    },
    onError: () => {
      toast({ type: 'error', title: 'Could not accept invite' });
    },
  });

  return (
    <main className="grid min-h-[calc(100vh-4rem)] place-items-center p-5">
      <section className="w-full max-w-md rounded-lg border bg-card p-6 text-center shadow-sm">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-md bg-secondary text-secondary-foreground">
          <MailCheck className="h-6 w-6" />
        </span>
        <h1 className="mt-4 text-xl font-semibold">Workspace invite</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Accept this invite to add the workspace to your dashboard.
        </p>

        {!token ? (
          <div className="mt-5 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            <TriangleAlert className="mx-auto mb-2 h-4 w-4" />
            This invite link is missing a token.
          </div>
        ) : mutation.isSuccess ? (
          <div className="mt-5 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
            <CheckCircle2 className="mx-auto mb-2 h-4 w-4" />
            Invite accepted. Redirecting...
          </div>
        ) : mutation.isError ? (
          <div className="mt-5 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            <TriangleAlert className="mx-auto mb-2 h-4 w-4" />
            {errorMessage(mutation.error)}
          </div>
        ) : null}

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button disabled={!token || mutation.isPending || mutation.isSuccess} onClick={() => mutation.mutate()}>
            {mutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            Accept invite
          </Button>
          <Button asChild variant="outline">
            <Link to="/dashboard">Dashboard</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
