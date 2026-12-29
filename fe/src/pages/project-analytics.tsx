import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { errorMessage } from '@/api/client';
import { projectApi } from '@/api/services';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { formatDuration } from '@/lib/utils';

const pieColors = ['#0e7490', '#65a30d', '#d97706', '#dc2626', '#64748b'];

const formatHour = (time: string) =>
  new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function ProjectAnalyticsPage() {
  const { id = '' } = useParams();
  const analytics = useQuery({
    queryKey: ['analytics', id],
    queryFn: () => projectApi.analytics(id),
    enabled: Boolean(id),
  });

  if (analytics.isLoading) {
    return <LoadingState label="Loading analytics" />;
  }

  if (analytics.isError || !analytics.data) {
    return <main className="p-5"><ErrorState message={errorMessage(analytics.error)} retry={() => analytics.refetch()} /></main>;
  }

  return (
    <main className="space-y-5 p-5">
      <div>
        <h1 className="text-xl font-semibold">Analytics</h1>
        <p className="text-sm text-muted-foreground">Traffic, latency, and status health over the last 24 hours.</p>
      </div>
      {analytics.data.requestsByEndpoint.length ? null : <EmptyState title="No requests in the last 24 hours." />}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Requests by endpoint</CardTitle></CardHeader>
          <CardContent className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.data.requestsByEndpoint.slice(0, 10)}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="endpoint" fontSize={11} interval={0} angle={-20} textAnchor="end" height={70} />
                <YAxis allowDecimals={false} fontSize={11} />
                <Tooltip />
                <Bar dataKey="count" fill="#0e7490" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Requests over time</CardTitle></CardHeader>
          <CardContent className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.data.requestsOverTime}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" fontSize={11} tickFormatter={formatHour} />
                <YAxis allowDecimals={false} fontSize={11} />
                <Tooltip labelFormatter={formatHour} />
                <Line type="monotone" dataKey="count" stroke="#0e7490" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Status code distribution</CardTitle></CardHeader>
          <CardContent className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip />
                <Pie data={analytics.data.statusDistribution} dataKey="count" nameKey="status" outerRadius={110} label={({ name, value }) => `${name}: ${value}`}>
                  {analytics.data.statusDistribution.map((entry, index) => (
                    <Cell key={entry.status} fill={pieColors[index % pieColors.length]} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Slowest endpoints</CardTitle></CardHeader>
          <CardContent>
            <div className="overflow-hidden rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="p-3">Endpoint</th>
                    <th className="p-3">Avg time</th>
                    <th className="p-3">Requests</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {analytics.data.slowestEndpoints.map((endpoint) => (
                    <tr key={endpoint.endpoint}>
                      <td className="p-3 font-medium">{endpoint.endpoint}</td>
                      <td className="p-3">{formatDuration(endpoint.avgResponseTime)}</td>
                      <td className="p-3">{endpoint.requests.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
