import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Braces,
  CalendarClock,
  Copy,
  FileJson,
  MailPlus,
  Plus,
  Search,
} from 'lucide-react';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { workspaceApi } from '@/api/services';
import type { Project } from '@/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState, ErrorState, SkeletonList } from '@/components/states';
import { useUiStore } from '@/stores/ui-store';
import { canCreateProject, canInviteMembers } from '@/lib/permissions';

const projectSchema = z.object({
  name: z.string().min(2),
  description: z.string().optional(),
});

export function WorkspaceProjectsPage() {
  const { slug = '' } = useParams();
  const [createOpen, setCreateOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [search, setSearch] = useState('');
  const projects = useQuery({
    queryKey: ['workspace-projects', slug],
    queryFn: () => workspaceApi.projects(slug),
    enabled: Boolean(slug),
  });
  const workspace = useQuery({
    queryKey: ['workspace', slug],
    queryFn: () => workspaceApi.get(slug),
    enabled: Boolean(slug),
  });
  const role = workspace.data?.role;
  const allowCreateProject = canCreateProject(role);
  const allowInviteMembers = canInviteMembers(role);
  const filteredProjects = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) {
      return projects.data ?? [];
    }

    return (projects.data ?? []).filter((project) =>
      [project.name, project.slug, project.description]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(term)),
    );
  }, [projects.data, search]);
  const latestProject = useMemo(() => {
    return [...(projects.data ?? [])].sort((a, b) =>
      new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
    )[0];
  }, [projects.data]);

  if (projects.isLoading) {
    return <main className="p-5"><SkeletonList rows={6} /></main>;
  }

  if (projects.isError) {
    return <main className="p-5"><ErrorState message="Could not load projects." retry={() => projects.refetch()} /></main>;
  }

  return (
    <main className="space-y-5 p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold">Projects</h1>
            <Badge className="border-cyan-200 bg-cyan-50 text-cyan-800">{slug}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage mock APIs, inspect traffic, and keep specs moving in this workspace.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {allowInviteMembers ? (
            <Button variant="outline" onClick={() => setInviteOpen(true)}>
              <MailPlus className="h-4 w-4" />
              Invite
            </Button>
          ) : null}
          {allowCreateProject ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Project
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <WorkspaceMetric icon={<Braces className="h-4 w-4" />} label="Projects" value={projects.data?.length ?? 0} />
        <WorkspaceMetric icon={<Activity className="h-4 w-4" />} label="Active mocks" value={projects.data?.length ?? 0} />
        <WorkspaceMetric
          icon={<CalendarClock className="h-4 w-4" />}
          label="Latest"
          value={latestProject?.name ?? '-'}
        />
      </div>

      <div className="flex flex-col gap-3 border-y bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search projects"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          Showing {filteredProjects.length} of {projects.data?.length ?? 0}
        </p>
      </div>

      {projects.data?.length && filteredProjects.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredProjects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      ) : projects.data?.length ? (
        <EmptyState title="No projects match your search." />
      ) : (
        <EmptyState
          title="No projects yet."
          action={
            allowCreateProject ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                Create project
              </Button>
            ) : undefined
          }
        />
      )}

      {allowCreateProject ? <CreateProjectDialog slug={slug} open={createOpen} onOpenChange={setCreateOpen} /> : null}
      {allowInviteMembers ? <InviteDialog slug={slug} open={inviteOpen} onOpenChange={setInviteOpen} /> : null}
    </main>
  );
}

function WorkspaceMetric({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
}) {
  return (
    <div className="flex min-h-20 items-center justify-between rounded-md border bg-card p-4">
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-1 truncate text-lg font-semibold">{typeof value === 'number' ? value.toLocaleString() : value}</p>
      </div>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-secondary text-secondary-foreground">
        {icon}
      </span>
    </div>
  );
}

function ProjectCard({ project }: { project: Project }) {
  const createdAt = project.createdAt ? new Date(project.createdAt).toLocaleDateString() : null;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="truncate">{project.name}</CardTitle>
            <p className="mt-1 truncate text-xs text-muted-foreground">{project.slug ?? project.id}</p>
          </div>
          <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">Ready</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="line-clamp-2 min-h-10 text-sm text-muted-foreground">
          {project.description || 'No description yet.'}
        </p>
        <div className="flex items-center justify-between rounded-md border bg-muted/35 px-3 py-2 text-xs text-muted-foreground">
          <span>Mock base</span>
          <code className="truncate text-foreground">/mock/{project.id}</code>
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{createdAt ? `Created ${createdAt}` : 'Created recently'}</span>
          <span>OpenAPI</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Button asChild variant="outline" size="sm">
            <Link className="flex items-center justify-center gap-2" to={`/project/${project.id}/spec`}>
              <FileJson className="h-4 w-4" />
              Spec
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link className="flex items-center justify-center gap-2" to={`/project/${project.id}/logs`}>
              <Activity className="h-4 w-4" />
              Logs
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link className="flex items-center justify-center gap-2" to={`/project/${project.id}/analytics`}>
              <BarChart3 className="h-4 w-4" />
              Stats
            </Link>
          </Button>
        </div>
        <Button asChild className="w-full" size="sm">
          <Link className="flex items-center justify-center gap-2" to={`/project/${project.id}/spec`}>
            Open project
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function CreateProjectDialog({ slug, open, onOpenChange }: { slug: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const toast = useUiStore((state) => state.toast);
  const form = useForm<z.infer<typeof projectSchema>>({ resolver: zodResolver(projectSchema) });
  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof projectSchema>) => workspaceApi.createProject(slug, values),
    onMutate: async (values) => {
      await queryClient.cancelQueries({ queryKey: ['workspace-projects', slug] });
      const previous = queryClient.getQueryData(['workspace-projects', slug]);
      queryClient.setQueryData(['workspace-projects', slug], (projects: unknown[] = []) => [
        ...projects,
        { id: `optimistic-${Date.now()}`, name: values.name, description: values.description },
      ]);
      return { previous };
    },
    onError: (_error, _values, context) => {
      queryClient.setQueryData(['workspace-projects', slug], context?.previous);
      toast({ type: 'error', title: 'Project was not created' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace-projects', slug] });
      onOpenChange(false);
      form.reset();
      toast({ type: 'success', title: 'Project created' });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader><DialogTitle>Create project</DialogTitle></DialogHeader>
      <DialogContent>
        <form className="space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
          <Input placeholder="Project name" {...form.register('name')} />
          <Textarea placeholder="Description" {...form.register('description')} />
          {mutation.isError ? <p className="text-sm text-rose-600">Could not create project.</p> : null}
          <Button disabled={mutation.isPending}>{mutation.isPending ? 'Creating...' : 'Create project'}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function InviteDialog({ slug, open, onOpenChange }: { slug: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [email, setEmail] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const toast = useUiStore((state) => state.toast);
  const mutation = useMutation({
    mutationFn: () => workspaceApi.invite(slug, { email }),
    onSuccess: (invite) => {
      const link = `${window.location.origin}/invites/accept?token=${encodeURIComponent(invite.token)}`;
      setInviteLink(link);
      setEmail('');
      toast({ type: 'success', title: 'Invite sent' });
    },
    onError: () => {
      toast({ type: 'error', title: 'Could not send invite' });
    },
  });
  const copyInviteLink = async () => {
    if (!inviteLink) {
      return;
    }

    await navigator.clipboard.writeText(inviteLink);
    toast({ type: 'success', title: 'Invite link copied' });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen);
        if (!nextOpen) {
          setInviteLink('');
          setEmail('');
        }
      }}
    >
      <DialogHeader><DialogTitle>Invite member</DialogTitle></DialogHeader>
      <DialogContent>
        <div className="space-y-4">
          {inviteLink ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Send this link to the invited teammate. They need to sign in with the invited email before accepting.
              </p>
              <div className="flex gap-2">
                <Input readOnly value={inviteLink} />
                <Button type="button" variant="outline" size="icon" onClick={copyInviteLink} aria-label="Copy invite link">
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <Button type="button" variant="outline" onClick={() => setInviteLink('')}>
                Invite another
              </Button>
            </div>
          ) : (
            <>
              <Input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="teammate@example.com" />
              {mutation.isError ? <p className="text-sm text-rose-600">Could not send invite.</p> : null}
              <Button disabled={!email || mutation.isPending} onClick={() => mutation.mutate()}>
                {mutation.isPending ? 'Sending...' : 'Send invite'}
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
