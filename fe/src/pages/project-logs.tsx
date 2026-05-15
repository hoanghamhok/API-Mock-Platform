import { memo, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Filter, X } from 'lucide-react';
import { useEndpoints } from '@/hooks/use-endpoints';
import { useDebounce } from '@/hooks/use-debounce';
import { useLogs } from '@/hooks/use-logs';
import { useLogStore } from '@/stores/log-store';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { cn, formatDuration, statusTone } from '@/lib/utils';
import type { RequestLog } from '@/types';

export function ProjectLogsPage() {
  const { id = '' } = useParams();
  const [filters, setFilters] = useState({ endpoint: '', method: '', status: '' });
  const debouncedFilters = useDebounce(filters, 300);
  const [selected, setSelected] = useState<RequestLog | null>(null);
  const parentRef = useRef<HTMLDivElement | null>(null);
  const logs = useLogStore((state) => state.logs);
  const query = useLogs(id, debouncedFilters);
  const endpoints = useEndpoints(id);

  const visibleLogs = useMemo(
    () =>
      logs.filter((log) => {
        const endpointMatch = debouncedFilters.endpoint ? log.path.includes(debouncedFilters.endpoint) : true;
        const methodMatch = debouncedFilters.method ? log.method === debouncedFilters.method.toUpperCase() : true;
        const statusMatch = debouncedFilters.status ? String(log.responseStatusCode).startsWith(debouncedFilters.status) : true;
        return endpointMatch && methodMatch && statusMatch;
      }),
    [debouncedFilters, logs],
  );
  const rowVirtualizer = useVirtualizer({
    count: visibleLogs.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 68,
    overscan: 10,
  });

  const timeline = useMemo(() => buildTimeline(visibleLogs), [visibleLogs]);

  if (query.isLoading && !logs.length) {
    return <LoadingState label="Loading request inspector" />;
  }

  if (query.isError) {
    return <main className="p-5"><ErrorState message="Could not load request logs." retry={() => query.refetch()} /></main>;
  }

  return (
    <main className="grid h-[calc(100vh-3.5rem)] grid-cols-[minmax(520px,1fr)_360px] overflow-hidden">
      <section className="flex min-w-0 flex-col">
        <div className="border-b bg-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h1 className="text-xl font-semibold">Request Inspector</h1>
              <p className="text-sm text-muted-foreground">Live traffic for project {id}</p>
            </div>
            <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">WebSocket live</Badge>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <Input placeholder="Filter endpoint" value={filters.endpoint} onChange={(event) => setFilters({ ...filters, endpoint: event.target.value })} />
            <Input placeholder="Method: GET" value={filters.method} onChange={(event) => setFilters({ ...filters, method: event.target.value })} />
            <Input placeholder="Status: 2 / 4 / 5" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })} />
          </div>
        </div>

        <div ref={parentRef} className="min-h-0 flex-1 overflow-y-auto">
          {visibleLogs.length ? (
            <div className="relative bg-card" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
              {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                const log = visibleLogs[virtualRow.index];
                return (
                  <LogRow
                    key={log.id ?? `${log.createdAt}-${virtualRow.index}`}
                    log={log}
                    onSelect={setSelected}
                    style={{
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                  />
                );
              })}
            </div>
          ) : (
            <div className="p-5">
              <EmptyState title="No requests match the current filters." action={<Filter className="h-4 w-4" />} />
            </div>
          )}
        </div>
      </section>

      <aside className="overflow-y-auto border-l bg-card p-4">
        <Card>
          <CardHeader><CardTitle>Requests per minute</CardTitle></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeline}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" fontSize={11} />
                <YAxis allowDecimals={false} fontSize={11} />
                <Tooltip />
                <Area type="monotone" dataKey="count" stroke="#0e7490" fill="#a5f3fc" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="mt-4">
          <CardHeader><CardTitle>Known endpoints</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {endpoints.data?.map((endpoint) => (
              <div key={endpoint.id} className="flex items-center gap-2 text-sm">
                <Badge className={cn('uppercase', `method-${endpoint.method.toLowerCase()}`)}>{endpoint.method}</Badge>
                <span className="truncate">{endpoint.path}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </aside>

      <LogDrawer log={selected} onClose={() => setSelected(null)} />
    </main>
  );
}

const LogRow = memo(function LogRow({
  log,
  onSelect,
  style,
}: {
  log: RequestLog;
  onSelect: (log: RequestLog) => void;
  style: React.CSSProperties;
}) {
  return (
    <button
      className="absolute left-0 top-0 grid h-[68px] w-full grid-cols-[90px_1fr_90px_90px] items-center gap-3 border-b px-4 py-3 text-left text-sm hover:bg-muted"
      style={style}
      onClick={() => onSelect(log)}
    >
      <Badge className={cn('justify-center uppercase', `method-${log.method.toLowerCase()}`)}>{log.method}</Badge>
      <div className="min-w-0">
        <p className="truncate font-medium">{log.path}</p>
        <p className="text-xs text-muted-foreground">{new Date(log.createdAt).toLocaleTimeString()}</p>
      </div>
      <Badge className={cn('justify-center', statusTone(log.responseStatusCode))}>{log.responseStatusCode}</Badge>
      <span className="text-right text-muted-foreground">{formatDuration(log.durationMs)}</span>
    </button>
  );
});

function LogDrawer({ log, onClose }: { log: RequestLog | null; onClose: () => void }) {
  if (!log) {
    return null;
  }
  return (
    <div className="fixed inset-y-0 right-0 z-40 w-full max-w-xl border-l bg-background shadow-xl">
      <div className="flex h-14 items-center justify-between border-b px-4">
        <div className="flex items-center gap-2">
          <Badge className={cn('uppercase', `method-${log.method.toLowerCase()}`)}>{log.method}</Badge>
          <span className="text-sm font-medium">{log.path}</span>
        </div>
        <Button size="icon" variant="ghost" onClick={onClose} aria-label="Close drawer">
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="h-[calc(100%-3.5rem)] space-y-4 overflow-y-auto p-4">
        <DetailBlock title="Request headers" value={log.requestHeaders} />
        <DetailBlock title="Request body" value={log.requestBody} />
        <DetailBlock title="Response body" value={log.responseBody} />
      </div>
    </div>
  );
}

function DetailBlock({ title, value }: { title: string; value: unknown }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      <pre className="max-h-80 overflow-auto rounded-md border bg-muted p-3 text-xs">
        {JSON.stringify(value ?? {}, null, 2)}
      </pre>
    </section>
  );
}

function buildTimeline(logs: RequestLog[]) {
  const buckets = new Map<string, number>();
  logs.forEach((log) => {
    const date = new Date(log.createdAt);
    date.setSeconds(0, 0);
    const key = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  });
  return [...buckets.entries()].slice(-30).map(([time, count]) => ({ time, count }));
}
