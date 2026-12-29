import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Boxes,
  FolderKanban,
  Plus,
  Search,
  Server,
  Users,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { errorMessage } from '@/api/client';
import { workspaceApi } from '@/api/services';
import type { Workspace } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, SkeletonList } from '@/components/states';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useUiStore } from '@/stores/ui-store';

const workspaceSchema = z.object({
  name: z.string().min(2, 'Workspace name must be at least 2 characters.'),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and hyphens.')
    .optional()
    .or(z.literal('')),
  description: z.string().optional(),
});

export function DashboardPage() {
  const [createOpen, setCreateOpen] = useState(false);
  const [search, setSearch] = useState('');
  const workspaces = useQuery({ queryKey: ['workspaces'], queryFn: workspaceApi.list });
  const stats = useQuery({ queryKey: ['workspace-stats'], queryFn: workspaceApi.stats });
  const filteredWorkspaces = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) {
      return workspaces.data ?? [];
    }

    return (workspaces.data ?? []).filter((workspace) =>
      [workspace.name, workspace.slug, workspace.role]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(term)),
    );
  }, [search, workspaces.data]);
  const busiestWorkspace = useMemo(() => {
    return [...(workspaces.data ?? [])].sort(
      (a, b) => (b.projectsCount ?? 0) - (a.projectsCount ?? 0),
    )[0];
  }, [workspaces.data]);

  if (workspaces.isLoading) {
    return <main className="p-5"><SkeletonList rows={5} /></main>;
  }

  if (workspaces.isError) {
    return <main className="p-5"><ErrorState message="Could not load workspaces." retry={() => workspaces.refetch()} /></main>;
  }

  return (
    <main className="space-y-5 p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold">Dashboard</h1>
            <Badge className="border-cyan-200 bg-cyan-50 text-cyan-800">Operations</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Workspaces, request volume, and current mock activity across your platform.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Workspace
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        <StatCard icon={<Users className="h-4 w-4" />} label="Workspaces" value={workspaces.data?.length ?? 0} />
        <StatCard icon={<FolderKanban className="h-4 w-4" />} label="Total projects" value={stats.data?.totalProjects ?? 0} />
        <StatCard icon={<Activity className="h-4 w-4" />} label="Requests today" value={stats.data?.totalRequestsToday ?? 0} />
        <StatCard icon={<Server className="h-4 w-4" />} label="Most active" value={busiestWorkspace?.name ?? '-'} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Workspaces</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  {filteredWorkspaces.length} visible of {workspaces.data?.length ?? 0}
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Search workspace"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {workspaces.data?.length && filteredWorkspaces.length ? (
              <div className="grid gap-3 lg:grid-cols-2">
                {filteredWorkspaces.map((workspace) => (
                  <WorkspaceCard key={workspace.id} workspace={workspace} />
                ))}
              </div>
            ) : workspaces.data?.length ? (
              <EmptyState title="No workspaces match your search." />
            ) : (
              <EmptyState
                title="No workspaces yet."
                action={
                  <Button onClick={() => setCreateOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Create workspace
                  </Button>
                }
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.data?.recentActivity?.length ? (
              <div className="space-y-3">
                {stats.data.recentActivity.map((item, index) => (
                  <div key={`${item}-${index}`} className="flex gap-3 rounded-md border bg-muted/35 p-3 text-sm">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-background">
                      <Activity className="h-4 w-4 text-cyan-700" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item}</p>
                      <p className="mt-1 text-xs text-muted-foreground">Request log event</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No recent activity." />
            )}
          </CardContent>
        </Card>
      </div>

      <CreateWorkspaceDialog open={createOpen} onOpenChange={setCreateOpen} />
    </main>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: number | string }) {
  return (
    <div className="flex min-h-24 items-center justify-between rounded-md border bg-card p-4">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-1 truncate text-2xl font-semibold">
            {typeof value === 'number' ? value.toLocaleString() : value}
          </p>
        </div>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-secondary text-secondary-foreground">
          {icon}
        </span>
    </div>
  );
}

function WorkspaceCard({ workspace }: { workspace: Workspace }) {
  return (
    <Link
      to={`/workspace/${workspace.slug}/projects`}
      className="group rounded-md border bg-background p-4 transition-colors hover:bg-muted/50"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-secondary text-secondary-foreground">
              <Boxes className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{workspace.name}</p>
              <p className="truncate text-xs text-muted-foreground">{workspace.slug}</p>
            </div>
          </div>
        </div>
        <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-md border bg-muted/35 p-2">
          <p className="text-muted-foreground">Projects</p>
          <p className="mt-1 text-base font-semibold">{workspace.projectsCount ?? 0}</p>
        </div>
        <div className="rounded-md border bg-muted/35 p-2">
          <p className="text-muted-foreground">Role</p>
          <p className="mt-1 truncate text-base font-semibold capitalize">{workspace.role ?? 'member'}</p>
        </div>
      </div>
    </Link>
  );
}

function CreateWorkspaceDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useUiStore((state) => state.toast);
  const form = useForm<z.infer<typeof workspaceSchema>>({
    resolver: zodResolver(workspaceSchema),
    defaultValues: { name: '', slug: '', description: '' },
  });

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof workspaceSchema>) =>
      workspaceApi.create({
        name: values.name,
        slug: values.slug || undefined,
        description: values.description || undefined,
      }),
    onSuccess: async (workspace) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['workspaces'] }),
        queryClient.invalidateQueries({ queryKey: ['workspace-stats'] }),
      ]);
      form.reset();
      onOpenChange(false);
      toast({ type: 'success', title: 'Workspace created' });
      navigate(`/workspace/${workspace.slug}/projects`);
    },
    onError: (error) => {
      toast({ type: 'error', title: 'Workspace was not created', description: errorMessage(error) });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <DialogTitle>Create workspace</DialogTitle>
      </DialogHeader>
      <DialogContent>
        <form className="space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
          <div className="space-y-2">
            <Input placeholder="Workspace name" {...form.register('name')} />
            {form.formState.errors.name ? (
              <p className="text-sm text-rose-600">{form.formState.errors.name.message}</p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Input placeholder="slug-optional" {...form.register('slug')} />
            {form.formState.errors.slug ? (
              <p className="text-sm text-rose-600">{form.formState.errors.slug.message}</p>
            ) : null}
          </div>
          <Textarea placeholder="Description" {...form.register('description')} />
          {mutation.isError ? <p className="text-sm text-rose-600">Could not create workspace.</p> : null}
          <Button disabled={mutation.isPending} type="submit">
            {mutation.isPending ? 'Creating...' : 'Create workspace'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
