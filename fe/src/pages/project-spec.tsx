import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import YAML from 'yaml';
import { AlertTriangle, Bot, CheckCircle2, FileJson, Settings, TestTube2 } from 'lucide-react';
import { aiApi, projectApi } from '@/api/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { useDebounce } from '@/hooks/use-debounce';
import { useEndpoints } from '@/hooks/use-endpoints';
import { useKeyboardShortcuts } from '@/hooks/use-keyboard-shortcuts';
import { useResizablePanels } from '@/hooks/use-resizable-panels';
import { canEditSpec, canUseAiTools } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui-store';
import type { Change, Endpoint, TestCase } from '@/types';

export function ProjectSpecPage() {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const project = useQuery({ queryKey: ['project', id], queryFn: () => projectApi.get(id), enabled: Boolean(id) });
  const spec = useQuery({ queryKey: ['project-spec', id], queryFn: () => projectApi.spec(id), enabled: Boolean(id) });
  const endpoints = useEndpoints(id);
  const tests = useQuery({ queryKey: ['test-cases', id], queryFn: () => projectApi.testCases(id), enabled: Boolean(id) });
  const [selectedEndpointId, setSelectedEndpointId] = useState<string | null>(null);
  const [editorValue, setEditorValue] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [changes, setChanges] = useState<Change[]>([]);
  const { leftWidth, rightWidth, startResize } = useResizablePanels();
  const toast = useUiStore((state) => state.toast);
  const role = project.data?.role;
  const allowEditSpec = canEditSpec(role);
  const allowAiTools = canUseAiTools(role);

  const activeEndpoint = useMemo(
    () => endpoints.data?.find((endpoint) => endpoint.id === selectedEndpointId) ?? endpoints.data?.[0],
    [endpoints.data, selectedEndpointId],
  );

  const debouncedSpec = useDebounce(editorValue, 500);

  useEffect(() => {
    if (!debouncedSpec.trim()) {
      return;
    }
    try {
      spec.data?.format === 'yaml' ? YAML.parse(debouncedSpec) : JSON.parse(debouncedSpec);
      setParseError(null);
    } catch (error) {
      setParseError(error instanceof Error ? error.message : 'Invalid spec');
    }
  }, [debouncedSpec, spec.data?.format]);

  useEffect(() => {
    if (spec.data && !editorValue) {
      setEditorValue(
        spec.data.format === 'yaml'
          ? YAML.stringify(spec.data.document)
          : JSON.stringify(spec.data.document, null, 2),
      );
    }
  }, [editorValue, spec.data]);

  const generateTests = useMutation({
    mutationFn: async () => {
      if (!allowAiTools) {
        throw new Error('Insufficient project permissions');
      }
      if (!activeEndpoint) {
        throw new Error('Select an endpoint first');
      }
      const job = await aiApi.generateTests(activeEndpoint.id);
      return job;
    },
    onSuccess: () => {
      window.setTimeout(() => queryClient.invalidateQueries({ queryKey: ['test-cases', id] }), 1500);
      toast({ type: 'success', title: 'AI test generation queued' });
    },
    onError: () => {
      toast({ type: 'error', title: 'Could not queue AI test generation' });
    },
  });

  const detectChanges = useMutation({
    mutationFn: () => {
      if (!allowAiTools) {
        throw new Error('Insufficient project permissions');
      }
      return aiApi.detectChanges(id);
    },
    onSuccess: (result) => {
      setChanges(result.changes);
      toast({ type: 'success', title: 'Change detection complete' });
    },
    onError: () => toast({ type: 'error', title: 'Change detection failed' }),
  });

  const saveSpec = useMutation({
    mutationFn: () => {
      if (!allowEditSpec) {
        throw new Error('Insufficient project permissions');
      }
      const parsed = spec.data?.format === 'yaml' ? YAML.parse(editorValue) : JSON.parse(editorValue);
      return projectApi.updateSpec(id, { document: parsed, format: spec.data?.format ?? 'json' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-spec', id] });
      toast({ type: 'success', title: 'Spec saved' });
    },
    onError: () => toast({ type: 'error', title: 'Spec was not saved', description: 'Fix parse errors and try again.' }),
  });

  const handleSave = useCallback(() => {
    if (allowEditSpec && !parseError && editorValue.trim()) {
      saveSpec.mutate();
    }
  }, [allowEditSpec, editorValue, parseError, saveSpec]);

  useKeyboardShortcuts(handleSave);

  if (project.isLoading || spec.isLoading || endpoints.isLoading) {
    return <LoadingState label="Loading spec workspace" />;
  }

  if (project.isError || spec.isError || endpoints.isError) {
    return <main className="p-5"><ErrorState message="Could not load project spec." retry={() => window.location.reload()} /></main>;
  }

  return (
    <main className="h-[calc(100vh-3.5rem)] overflow-hidden">
      <div
        className="grid h-full"
        style={{ gridTemplateColumns: `${leftWidth}px 6px minmax(420px,1fr) 6px ${rightWidth}px` }}
      >
        <aside className="overflow-y-auto border-r bg-card">
          <div className="border-b p-4">
            <h1 className="text-base font-semibold">Endpoints</h1>
            <p className="text-sm text-muted-foreground">{endpoints.data?.length ?? 0} routes parsed from spec</p>
          </div>
          <EndpointList
            endpoints={endpoints.data ?? []}
            selectedId={activeEndpoint?.id}
            onSelect={setSelectedEndpointId}
          />
        </aside>
        <ResizeHandle onMouseDown={() => startResize('left')} />

        <section className="flex min-w-0 flex-col">
          <div className="flex h-14 items-center justify-between border-b px-4">
            <div className="flex items-center gap-2">
              <FileJson className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium">{spec.data?.name}</span>
              <Badge className="border-slate-200 bg-slate-50 text-slate-700">v{spec.data?.version}</Badge>
              <Badge className="capitalize">{role ?? 'viewer'}</Badge>
            </div>
            <div className="flex items-center gap-2">
              {parseError ? (
                <Badge className="border-rose-200 bg-rose-50 text-rose-700">Parse error</Badge>
              ) : (
                <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">
                  <CheckCircle2 className="mr-1 h-3 w-3" />
                  Valid
                </Badge>
              )}
              <Button
                variant="outline"
                onClick={() => detectChanges.mutate()}
                disabled={!allowAiTools || detectChanges.isPending}
                title={allowAiTools ? undefined : 'Member role or higher is required'}
              >
                <AlertTriangle className="h-4 w-4" />
                Detect changes
              </Button>
              <Button
                onClick={handleSave}
                disabled={!allowEditSpec || Boolean(parseError) || saveSpec.isPending}
                title={allowEditSpec ? undefined : 'Member role or higher is required'}
              >
                {saveSpec.isPending ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </div>
          {parseError ? <div className="border-b bg-rose-50 px-4 py-2 text-sm text-rose-700">{parseError}</div> : null}
          {changes.some((change) => change.type === 'breaking') ? (
            <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
              Breaking changes detected: {changes.filter((change) => change.type === 'breaking').length}
            </div>
          ) : null}
          <div className="min-h-0 flex-1">
            <Editor
              height="100%"
              language={spec.data?.format === 'yaml' ? 'yaml' : 'json'}
              value={editorValue}
              onChange={(value) => setEditorValue(value ?? '')}
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                readOnly: !allowEditSpec,
                scrollBeyondLastLine: false,
                wordWrap: 'on',
              }}
            />
          </div>
        </section>
        <ResizeHandle onMouseDown={() => startResize('right')} />

        <aside className="overflow-y-auto border-l bg-card">
          <div className="border-b p-4">
            <h2 className="text-base font-semibold">Endpoint panel</h2>
            <p className="text-sm text-muted-foreground">{activeEndpoint ? `${activeEndpoint.method} ${activeEndpoint.path}` : 'No endpoint selected'}</p>
          </div>
          <div className="p-4">
            <Tabs defaultValue="scenarios">
              <TabsList className="grid-cols-3">
                <TabsTrigger value="scenarios">Scenarios</TabsTrigger>
                <TabsTrigger value="tests">Test Cases</TabsTrigger>
                <TabsTrigger value="settings">Settings</TabsTrigger>
              </TabsList>
              <TabsContent value="scenarios">
                <ScenarioPanel endpoint={activeEndpoint} />
              </TabsContent>
              <TabsContent value="tests">
                <TestPanel
                  tests={tests.data ?? []}
                  loading={tests.isLoading}
                  generating={generateTests.isPending}
                  onGenerate={() => generateTests.mutate()}
                  canGenerate={allowAiTools}
                  jobId={(generateTests.data as { jobId?: string } | undefined)?.jobId}
                />
              </TabsContent>
              <TabsContent value="settings">
                <SettingsPanel projectId={id} endpoint={activeEndpoint} />
                <div className="mt-3 space-y-3 text-sm">
                  <Button variant="outline" asChild className="w-full">
                    <Link className="flex items-center justify-center gap-2" to={`/project/${id}/logs`}>
                      <Settings className="h-4 w-4" />
                      Open request inspector
                    </Link>
                  </Button>
                  <Button variant="outline" asChild className="w-full">
                    <Link className="flex items-center justify-center" to={`/project/${id}/analytics`}>
                      View analytics
                    </Link>
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </aside>
      </div>
    </main>
  );
}

const EndpointList = memo(function EndpointList({
  endpoints,
  selectedId,
  onSelect,
}: {
  endpoints: Endpoint[];
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  if (!endpoints.length) {
    return <div className="p-4"><EmptyState title="No endpoints parsed." /></div>;
  }

  return (
    <div className="divide-y">
      {endpoints.map((endpoint) => (
        <button
          key={endpoint.id}
          className={cn('w-full px-4 py-3 text-left hover:bg-muted', selectedId === endpoint.id && 'bg-muted')}
          onClick={() => onSelect(endpoint.id)}
        >
          <div className="flex items-center gap-2">
            <Badge className={cn('uppercase', `method-${endpoint.method.toLowerCase()}`)}>{endpoint.method}</Badge>
            <span className="truncate text-sm font-medium">{endpoint.path}</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Status {endpoint.statusCode ?? 200}</p>
        </button>
      ))}
    </div>
  );
});

function ResizeHandle({ onMouseDown }: { onMouseDown: () => void }) {
  return (
    <button
      className="cursor-col-resize border-x bg-muted/40 hover:bg-primary/20"
      onMouseDown={onMouseDown}
      aria-label="Resize panel"
    />
  );
}

function ScenarioPanel({ endpoint }: { endpoint?: Endpoint }) {
  if (!endpoint) {
    return <EmptyState title="Select an endpoint to view scenarios." />;
  }
  return (
    <div className="space-y-3">
      <Card><CardContent><p className="text-sm font-medium">Default {endpoint.statusCode ?? 200}</p><p className="mt-1 text-sm text-muted-foreground">Current mock response for this endpoint.</p></CardContent></Card>
      <pre className="max-h-64 overflow-auto rounded-md border bg-muted p-3 text-xs">
        {JSON.stringify(endpoint.responseBody ?? {}, null, 2)}
      </pre>
    </div>
  );
}

const TestPanel = memo(function TestPanel({
  tests,
  loading,
  generating,
  onGenerate,
  canGenerate,
  jobId,
}: {
  tests: TestCase[];
  loading: boolean;
  generating: boolean;
  onGenerate: () => void;
  canGenerate: boolean;
  jobId?: string;
}) {
  return (
    <div className="space-y-3">
      <Button
        className="w-full"
        onClick={onGenerate}
        disabled={!canGenerate || generating}
        title={canGenerate ? undefined : 'Member role or higher is required'}
      >
        <Bot className="h-4 w-4" />
        {generating ? 'Generating...' : 'Generate Tests with AI'}
      </Button>
      {jobId ? <p className="text-xs text-muted-foreground">Queued job {jobId}</p> : null}
      {loading ? <LoadingState label="Loading test cases" /> : null}
      {!loading && !tests.length ? <EmptyState title="No AI test cases yet." /> : null}
      <div className="space-y-3">
        {tests.map((test, index) => (
          <Card key={test.id ?? `${test.title}-${index}`}>
            <CardContent>
              <div className="flex items-start gap-2">
                <TestTube2 className="mt-0.5 h-4 w-4 text-primary" />
                <div>
                  <p className="text-sm font-medium">{test.title}</p>
                  <p className="text-xs text-muted-foreground">{test.description}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
});

function SettingsPanel({ projectId, endpoint }: { projectId: string; endpoint?: Endpoint }) {
  const toast = useUiStore((state) => state.toast);
  const mockUrl = `${window.location.origin.replace('5173', '3000')}/mock/${projectId}${endpoint?.path ?? ''}`;
  const curl = `curl -i -X ${endpoint?.method ?? 'GET'} "${mockUrl}"`;

  const copy = async (label: string, value: string) => {
    await navigator.clipboard.writeText(value);
    toast({ type: 'success', title: `${label} copied` });
  };

  return (
    <div className="space-y-2">
      <Button className="w-full" variant="outline" onClick={() => copy('Mock URL', mockUrl)}>
        Copy mock URL
      </Button>
      <Button className="w-full" variant="outline" onClick={() => copy('curl command', curl)}>
        Copy curl command
      </Button>
    </div>
  );
}
