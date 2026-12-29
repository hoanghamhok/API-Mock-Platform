import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Bot, CheckCircle2, FileJson, Settings, TestTube2, Upload, X } from 'lucide-react';
import { errorMessage } from '@/api/client';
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
import { curlCommand, mockUrl } from '@/lib/mock-request';
import { canEditSpec, canUseAiTools } from '@/lib/permissions';
import { findSpecError, formatSpec, parseSpec } from '@/lib/spec-text';
import { cn, statusTone } from '@/lib/utils';
import { useUiStore } from '@/stores/ui-store';
import type { ApiSpec, Change, ChangeReport, Endpoint, TestCase } from '@/types';

export function ProjectSpecPage() {
  const { id = '' } = useParams();
  // The key gives every project its own draft and selection.
  return <SpecWorkspace key={id} id={id} />;
}

function SpecWorkspace({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const project = useQuery({ queryKey: ['project', id], queryFn: () => projectApi.get(id) });
  const spec = useQuery({ queryKey: ['project-spec', id], queryFn: () => projectApi.spec(id) });
  const endpoints = useEndpoints(id);
  const tests = useQuery({ queryKey: ['test-cases', id], queryFn: () => projectApi.testCases(id) });
  const [selectedEndpointId, setSelectedEndpointId] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [report, setReport] = useState<ChangeReport | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const { leftWidth, rightWidth, startResize } = useResizablePanels();
  const toast = useUiStore((state) => state.toast);
  const role = project.data?.role;
  const allowEditSpec = canEditSpec(role);
  const allowAiTools = canUseAiTools(role);

  const format = spec.data?.format ?? 'json';
  const savedText = useMemo(
    () => (spec.data ? formatSpec(spec.data.document, spec.data.format) : ''),
    [spec.data],
  );
  const text = draft ?? savedText;
  const isChanged = text !== savedText;
  const debouncedText = useDebounce(text, 500);
  const parseError = useMemo(() => findSpecError(debouncedText, format), [debouncedText, format]);

  const activeEndpoint = useMemo(
    () => endpoints.data?.find((endpoint) => endpoint.id === selectedEndpointId) ?? endpoints.data?.[0],
    [endpoints.data, selectedEndpointId],
  );
  const endpointTests = useMemo(
    () =>
      (tests.data ?? []).filter(
        (test) => test.method === activeEndpoint?.method && test.path === activeEndpoint.path,
      ),
    [activeEndpoint, tests.data],
  );

  // A new spec version comes with new endpoints and without test cases.
  const showSavedSpec = (saved: ApiSpec) => {
    queryClient.setQueryData(['project-spec', id], saved);
    void queryClient.invalidateQueries({ queryKey: ['endpoints', id] });
    void queryClient.invalidateQueries({ queryKey: ['test-cases', id] });
    setReport(null);
  };

  const saveSpec = useMutation({
    mutationFn: (value: string) =>
      projectApi.updateSpec(id, { document: parseSpec(value, format), format }),
    onSuccess: (saved, value) => {
      showSavedSpec(saved);
      // Keep what was typed while the request was on its way.
      setDraft((current) => (current === value ? null : current));
      toast({ type: 'success', title: 'Spec saved' });
    },
    onError: (error) =>
      toast({ type: 'error', title: 'Spec was not saved', description: errorMessage(error) }),
  });

  const uploadSpec = useMutation({
    mutationFn: (file: File) => projectApi.uploadSpec(id, file),
    onSuccess: (saved) => {
      showSavedSpec(saved);
      setDraft(null);
      toast({ type: 'success', title: 'Spec uploaded' });
    },
    onError: (error) =>
      toast({ type: 'error', title: 'Spec was not uploaded', description: errorMessage(error) }),
  });

  const generateTests = useMutation({
    mutationFn: async (endpointId: string) => {
      const { jobId } = await aiApi.generateTests(endpointId);
      await aiApi.waitForJob(jobId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['test-cases', id] });
      toast({ type: 'success', title: 'Test cases are ready' });
    },
    onError: (error) =>
      toast({ type: 'error', title: 'No test cases were generated', description: errorMessage(error) }),
  });

  const detectChanges = useMutation({
    mutationFn: () => aiApi.detectChanges(id),
    onSuccess: setReport,
    onError: (error) =>
      toast({ type: 'error', title: 'Change detection failed', description: errorMessage(error) }),
  });

  const { mutate: save, isPending: isSaving } = saveSpec;
  const canSave = allowEditSpec && isChanged && !parseError && !isSaving;
  const handleSave = useCallback(() => {
    if (canSave) {
      save(text);
    }
  }, [canSave, save, text]);

  useKeyboardShortcuts(handleSave);

  if (project.isLoading || spec.isLoading || endpoints.isLoading) {
    return <LoadingState label="Loading spec workspace" />;
  }

  const loadError = project.error ?? spec.error ?? endpoints.error;
  if (loadError) {
    return (
      <main className="p-5">
        <ErrorState message={errorMessage(loadError)} retry={() => window.location.reload()} />
      </main>
    );
  }

  const memberOnly = 'Member role or higher is required';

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
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <FileJson className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="truncate text-sm font-medium">{spec.data?.name}</span>
              <Badge className="border-slate-200 bg-slate-50 text-slate-700">v{spec.data?.version}</Badge>
              <Badge className="capitalize">{role ?? 'viewer'}</Badge>
              {parseError ? (
                <Badge className="border-rose-200 bg-rose-50 text-rose-700">Parse error</Badge>
              ) : isChanged ? (
                <Badge className="border-amber-200 bg-amber-50 text-amber-700">Unsaved</Badge>
              ) : (
                <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">
                  <CheckCircle2 className="mr-1 h-3 w-3" />
                  Saved
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                onClick={() => detectChanges.mutate()}
                disabled={!allowAiTools || detectChanges.isPending}
                title={allowAiTools ? 'Compare the last two saved versions' : memberOnly}
              >
                <AlertTriangle className="h-4 w-4" />
                Detect changes
              </Button>
              <input
                ref={fileInput}
                type="file"
                accept=".json,.yaml,.yml"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  // Otherwise choosing the same file again would not be a change.
                  event.target.value = '';
                  if (file) {
                    uploadSpec.mutate(file);
                  }
                }}
              />
              <Button
                variant="outline"
                onClick={() => fileInput.current?.click()}
                disabled={!allowEditSpec || uploadSpec.isPending}
                title={allowEditSpec ? 'Replace the spec with a JSON or YAML file' : memberOnly}
              >
                <Upload className="h-4 w-4" />
                Upload
              </Button>
              <Button onClick={handleSave} disabled={!canSave} title={allowEditSpec ? 'Ctrl+S' : memberOnly}>
                {isSaving ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </div>
          {parseError ? <div className="border-b bg-rose-50 px-4 py-2 text-sm text-rose-700">{parseError}</div> : null}
          {report ? <ChangePanel report={report} onClose={() => setReport(null)} /> : null}
          <div className="min-h-0 flex-1">
            <Editor
              height="100%"
              language={format}
              value={text}
              onChange={(value) => setDraft(value ?? '')}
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
                <ScenarioPanel projectId={id} endpoint={activeEndpoint} />
              </TabsContent>
              <TabsContent value="tests">
                <TestPanel
                  tests={endpointTests}
                  loading={tests.isLoading}
                  generating={generateTests.isPending}
                  onGenerate={() => activeEndpoint && generateTests.mutate(activeEndpoint.id)}
                  canGenerate={allowAiTools && Boolean(activeEndpoint)}
                  hint={allowAiTools ? undefined : memberOnly}
                />
              </TabsContent>
              <TabsContent value="settings">
                <SettingsPanel projectId={id} endpoint={activeEndpoint} />
              </TabsContent>
            </Tabs>
          </div>
        </aside>
      </div>
    </main>
  );
}

const changeTones: Record<Change['type'], string> = {
  breaking: 'border-rose-200 bg-rose-50 text-rose-700',
  'non-breaking': 'border-slate-200 bg-slate-50 text-slate-700',
  addition: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

function ChangePanel({ report, onClose }: { report: ChangeReport; onClose: () => void }) {
  const { breaking, nonBreaking, additions } = report.summary;
  return (
    <div className="max-h-64 overflow-y-auto border-b bg-muted/35 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium">
          {report.changes.length
            ? `Since the previous version: ${breaking} breaking, ${nonBreaking} non-breaking, ${additions} added`
            : 'Nothing that matters to clients changed since the previous version.'}
        </p>
        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={onClose} aria-label="Close changes">
          <X className="h-4 w-4" />
        </Button>
      </div>
      <ul className="mt-2 space-y-2">
        {report.changes.map((change) => (
          <li key={`${change.location} ${change.description}`} className="flex items-start gap-2 text-sm">
            <Badge className={cn('shrink-0', changeTones[change.type])}>{change.type}</Badge>
            <div className="min-w-0">
              <p className="break-words font-medium">{change.location}</p>
              <p className="break-words text-xs text-muted-foreground">{change.description}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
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

function JsonBlock({ value }: { value: unknown }) {
  return (
    <pre className="max-h-64 overflow-auto rounded-md border bg-muted p-3 text-xs">
      {JSON.stringify(value ?? {}, null, 2)}
    </pre>
  );
}

function ScenarioPanel({ projectId, endpoint }: { projectId: string; endpoint?: Endpoint }) {
  const copy = useCopy();
  if (!endpoint) {
    return <EmptyState title="Select an endpoint to view scenarios." />;
  }
  const scenarios = (endpoint.scenarios ?? []).filter(({ name }) => name !== String(endpoint.statusCode));
  return (
    <div className="space-y-3">
      <Card>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">Default</p>
            <Badge className={statusTone(endpoint.statusCode ?? 200)}>{endpoint.statusCode ?? 200}</Badge>
          </div>
          <JsonBlock value={endpoint.responseBody} />
        </CardContent>
      </Card>
      {scenarios.length ? (
        <p className="text-xs text-muted-foreground">
          Send the header <code>X-Mock-Scenario</code> with one of these names to get another response.
        </p>
      ) : null}
      {scenarios.map((scenario) => (
        <Card key={scenario.id}>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-medium">{scenario.name}</p>
              <div className="flex items-center gap-2">
                <Badge className={statusTone(scenario.statusCode)}>{scenario.statusCode}</Badge>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => copy('curl command', curlCommand(projectId, endpoint, scenario.name))}
                >
                  Copy curl
                </Button>
              </div>
            </div>
            <JsonBlock value={scenario.responseBody} />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

const TestPanel = memo(function TestPanel({
  tests,
  loading,
  generating,
  onGenerate,
  canGenerate,
  hint,
}: {
  tests: TestCase[];
  loading: boolean;
  generating: boolean;
  onGenerate: () => void;
  canGenerate: boolean;
  hint?: string;
}) {
  return (
    <div className="space-y-3">
      <Button className="w-full" onClick={onGenerate} disabled={!canGenerate || generating} title={hint}>
        <Bot className="h-4 w-4" />
        {generating ? 'Generating...' : 'Generate test cases'}
      </Button>
      {loading ? <LoadingState label="Loading test cases" /> : null}
      {!loading && !tests.length ? <EmptyState title="No test cases for this endpoint yet." /> : null}
      <div className="space-y-3">
        {tests.map((test) => (
          <Card key={test.id}>
            <CardContent>
              <div className="flex items-start gap-2">
                <TestTube2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{test.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {test.model === 'built-in' ? 'Derived from the spec' : `Written by ${test.model}`}
                  </p>
                  <details className="mt-2 text-xs">
                    <summary className="cursor-pointer text-primary">Request and expected response</summary>
                    <div className="mt-2 space-y-2">
                      <JsonBlock value={test.request} />
                      <JsonBlock value={test.expectedResponse} />
                    </div>
                  </details>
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
  const copy = useCopy();
  return (
    <div className="space-y-2">
      <code className="block break-all rounded-md border bg-muted p-3 text-xs">{mockUrl(projectId, endpoint)}</code>
      <Button className="w-full" variant="outline" onClick={() => copy('Mock URL', mockUrl(projectId, endpoint))}>
        Copy mock URL
      </Button>
      <Button className="w-full" variant="outline" onClick={() => copy('curl command', curlCommand(projectId, endpoint))}>
        Copy curl command
      </Button>
      <Button variant="outline" asChild className="w-full">
        <Link to={`/project/${projectId}/logs`}>
          <Settings className="h-4 w-4" />
          Open request inspector
        </Link>
      </Button>
      <Button variant="outline" asChild className="w-full">
        <Link to={`/project/${projectId}/analytics`}>View analytics</Link>
      </Button>
    </div>
  );
}

function useCopy() {
  const toast = useUiStore((state) => state.toast);
  return async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast({ type: 'success', title: `${label} copied` });
    } catch {
      // Browsers only allow this on https and localhost.
      toast({ type: 'error', title: `${label} was not copied`, description: value });
    }
  };
}
