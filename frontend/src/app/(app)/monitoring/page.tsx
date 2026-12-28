'use client';

import { useEffect, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, ApiError, toQuery } from '@/lib/api';
import type { Metric, Paginated, Server } from '@/lib/types';
import { Card, EmptyState, ErrorState, LoadingState, PageHeader, Status } from '@/components/ui';

export default function MonitoringPage() {
    const [servers, setServers] = useState<Server[]>([]);
    const [serverId, setServerId] = useState('');
    const [metrics, setMetrics] = useState<Metric[]>([]);
    const [range, setRange] = useState('24h');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        api<Paginated<Server>>('/servers?page=1&limit=100').then(result => {
            setServers(result.data);
            if (result.data.length) setServerId(result.data[0].id);
        }).catch(err => setError(err instanceof ApiError ? err.message : 'Unable to load servers.')).finally(() => setLoading(false));
    }, []);

    useEffect(() => {
        if (!serverId) return;
        const timer = window.setTimeout(() => { setLoading(true); setError(''); }, 0);
        const now = new Date(); const from = new Date(now);
        if (range === '7d') from.setDate(from.getDate() - 7); else if (range === '1h') from.setHours(from.getHours() - 1); else from.setHours(from.getHours() - 24);
        const query = toQuery({ from: from.toISOString(), to: now.toISOString(), page: 1, limit: 500 });
        api<Paginated<Metric>>(`/monitoring/servers/${serverId}/metrics?${query}`).then(result => setMetrics(result.data)).catch(err => setError(err instanceof ApiError ? err.message : 'Unable to load metric history.')).finally(() => setLoading(false));
        return () => window.clearTimeout(timer);
    }, [serverId, range]);

    const selected = servers.find(server => server.id === serverId);
    const latest = metrics[metrics.length - 1];

    return <><PageHeader title="Monitoring" description="Server CPU, RAM, and availability history" action={<div className="toolbar"><select className="search-input" style={{ width: 210 }} aria-label="Server" value={serverId} onChange={e => setServerId(e.target.value)}><option value="">Select server</option>{servers.map(server => <option key={server.id} value={server.id}>{server.provider} · {server.region}</option>)}</select><select className="search-input" style={{ width: 130 }} aria-label="Time range" value={range} onChange={e => setRange(e.target.value)}><option value="1h">Last hour</option><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option></select></div>} />
        {loading ? <LoadingState /> : error ? <ErrorState message={error} /> : !serverId ? <Card><EmptyState title="No servers available" text="Create a server before viewing monitoring history." /></Card> : <><div className="metric-grid"><Card className="metric-card"><div className="metric-card-top"><span>Latest CPU</span></div><strong>{latest ? `${latest.cpuUsage.toFixed(1)}%` : '-'}</strong><small>{selected?.status || 'Unknown status'}</small></Card><Card className="metric-card"><div className="metric-card-top"><span>Latest RAM</span></div><strong>{latest ? `${latest.ramUsage.toFixed(1)}%` : '-'}</strong><small>{selected?.region || 'No region'}</small></Card><Card className="metric-card"><div className="metric-card-top"><span>Availability</span></div><strong>{latest ? (latest.available ? 'Up' : 'Down') : '-'}</strong><small>{latest ? new Date(latest.timestamp).toLocaleString() : 'No sample'}</small></Card><Card className="metric-card"><div className="metric-card-top"><span>Samples</span></div><strong>{metrics.length}</strong><small>{range}</small></Card></div><Card className="chart-card"><div className="card-header"><h2>Metric history</h2>{latest && <Status value={latest.available ? 'Available' : 'Unavailable'} />}</div>{metrics.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={metrics}><defs><linearGradient id="cpu" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#1f8f5f" stopOpacity={0.28} /><stop offset="95%" stopColor="#1f8f5f" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#edf1ee" vertical={false} /><XAxis dataKey="timestamp" tickFormatter={v => new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} tick={{ fontSize: 11, fill: '#68766f' }} axisLine={false} /><YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#68766f' }} axisLine={false} /><Tooltip labelFormatter={v => new Date(String(v)).toLocaleString()} /><Area type="monotone" dataKey="cpuUsage" name="CPU" stroke="#1f8f5f" fill="url(#cpu)" /><Area type="monotone" dataKey="ramUsage" name="RAM" stroke="#3f7185" fill="#dfeaf0" /></AreaChart></ResponsiveContainer></div> : <EmptyState title="No metrics in this range" text="The server may be stopped or has not produced a sample yet." />}</Card></>}
    </>;
}
