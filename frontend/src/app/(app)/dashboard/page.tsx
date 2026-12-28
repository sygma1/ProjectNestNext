'use client';

import { useCallback, useEffect, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Boxes, Server, AppWindow, TriangleAlert } from 'lucide-react';
import { api, ApiError, toQuery } from '@/lib/api';
import type { DashboardSummary, MetricBucket } from '@/lib/types';
import { Card, EmptyState, ErrorState, LoadingState, PageHeader, Status } from '@/components/ui';

export default function DashboardPage() {
    const [summary, setSummary] = useState<DashboardSummary | null>(null);
    const [buckets, setBuckets] = useState<MetricBucket[]>([]);
    const [range, setRange] = useState('24h');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        setLoading(true); setError('');
        const now = new Date();
        const from = new Date(now);
        if (range === '7d') from.setDate(from.getDate() - 7); else from.setHours(from.getHours() - 24);
        const query = toQuery({ from: from.toISOString(), to: now.toISOString() });
        try {
            const [nextSummary, metrics] = await Promise.all([
                api<DashboardSummary>(`/dashboard/summary?${query}`),
                api<{ data: MetricBucket[] }>(`/dashboard/metrics?${query}`),
            ]);
            setSummary(nextSummary); setBuckets(metrics.data);
        } catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to load dashboard data.'); }
        finally { setLoading(false); }
    }, [range]);

    useEffect(() => {
        const timer = window.setTimeout(() => { void load(); }, 0);
        return () => window.clearTimeout(timer);
    }, [load]);

    const cards = summary ? [
        { label: 'Projects', value: summary.counts.projects, detail: `${summary.counts.teams} teams`, icon: Boxes },
        { label: 'Servers', value: summary.counts.servers, detail: `${summary.counts.activeServers} active`, icon: Server },
        { label: 'Applications', value: summary.counts.applications, detail: 'Across all projects', icon: AppWindow },
        { label: 'Open incidents', value: summary.alerts.incidents.open, detail: `${summary.alerts.enabled} rules enabled`, icon: TriangleAlert },
    ] : [];

    return <><PageHeader title="Operations overview" description="Live infrastructure health and alert activity" action={<select className="search-input" style={{ width: 130 }} aria-label="Time range" value={range} onChange={e => setRange(e.target.value)}><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option></select>} />
        {loading ? <LoadingState /> : error ? <ErrorState message={error} onRetry={() => void load()} /> : summary ? <><div className="metric-grid">{cards.map(({ label, value, detail, icon: Icon }) => <Card key={label} className="metric-card"><div className="metric-card-top"><span>{label}</span><Icon size={17} /></div><strong>{value}</strong><small>{detail}</small></Card>)}</div><div className="dashboard-grid"><Card className="chart-card"><div className="card-header"><h2>Resource utilization</h2><Status value={summary.metrics.availabilityPercent === null ? 'No metric data' : `${summary.metrics.availabilityPercent.toFixed(1)}% available`} tone={summary.metrics.availabilityPercent === null ? 'gray' : 'green'} /></div>{buckets.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={buckets}><defs><linearGradient id="cpu" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#1f8f5f" stopOpacity={0.28} /><stop offset="95%" stopColor="#1f8f5f" stopOpacity={0} /></linearGradient><linearGradient id="ram" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#3f7185" stopOpacity={0.22} /><stop offset="95%" stopColor="#3f7185" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#edf1ee" vertical={false} /><XAxis dataKey="timestamp" tickFormatter={v => new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} tick={{ fontSize: 11, fill: '#68766f' }} axisLine={false} /><YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#68766f' }} axisLine={false} /><Tooltip labelFormatter={v => new Date(String(v)).toLocaleString()} /><Area type="monotone" dataKey="averageCpu" name="CPU" stroke="#1f8f5f" fill="url(#cpu)" /><Area type="monotone" dataKey="averageRam" name="RAM" stroke="#3f7185" fill="url(#ram)" /></AreaChart></ResponsiveContainer></div> : <EmptyState title="No metric samples" text="Start or activate servers to collect simulated monitoring data." />}</Card><Card><div className="card-header"><h2>Alert summary</h2></div><div className="card-body"><div className="breakdown"><div className="breakdown-row"><span>Configured rules</span><strong>{summary.alerts.total}</strong></div><div className="breakdown-row"><span>Open incidents</span><strong>{summary.alerts.incidents.open}</strong></div><div className="breakdown-row"><span>Resolved incidents</span><strong>{summary.alerts.incidents.resolved}</strong></div><div className="breakdown-row"><span>Average CPU</span><strong>{summary.metrics.averageCpu === null ? '—' : `${summary.metrics.averageCpu.toFixed(1)}%`}</strong></div><div className="breakdown-row"><span>Average RAM</span><strong>{summary.metrics.averageRam === null ? '—' : `${summary.metrics.averageRam.toFixed(1)}%`}</strong></div><div className="breakdown-row"><span>Metric samples</span><strong>{summary.metrics.samples}</strong></div></div></div></Card></div></> : null}
    </>;
}
