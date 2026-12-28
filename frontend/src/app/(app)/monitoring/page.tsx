'use client';

import { useEffect, useState } from 'react';
import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { api, ApiError, toQuery } from '@/lib/api';
import type { Metric, Paginated, Server } from '@/lib/types';
import {
    Card,
    EmptyState,
    ErrorState,
    LoadingState,
    PageHeader,
    Status,
} from '@/components/ui';

export default function MonitoringPage() {
    const [servers, setServers] = useState<Server[]>([]);
    const [serverId, setServerId] = useState('');
    const [metrics, setMetrics] = useState<Metric[]>([]);
    const [range, setRange] = useState('24h');
    const [serversLoading, setServersLoading] = useState(true);
    const [completedQueryKey, setCompletedQueryKey] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        let cancelled = false;
        api<Paginated<Server>>('/servers?page=1&limit=100')
            .then((result) => {
                if (cancelled) return;
                setServers(result.data);
                if (result.data.length) setServerId(result.data[0].id);
            })
            .catch((err) => {
                if (!cancelled) {
                    setError(
                        err instanceof ApiError
                            ? err.message
                            : 'Unable to load servers.',
                    );
                }
            })
            .finally(() => {
                if (!cancelled) setServersLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (!serverId) return;

        let cancelled = false;
        const queryKey = `${serverId}:${range}`;
        const now = new Date();
        const from = new Date(now);
        if (range === '7d') from.setDate(from.getDate() - 7);
        else if (range === '1h') from.setHours(from.getHours() - 1);
        else from.setHours(from.getHours() - 24);
        const query = toQuery({
            from: from.toISOString(),
            to: now.toISOString(),
            page: 1,
            limit: 500,
        });

        api<Paginated<Metric>>(
            `/monitoring/servers/${serverId}/metrics?${query}`,
        )
            .then((result) => {
                if (!cancelled) {
                    setMetrics(result.data);
                    setError('');
                }
            })
            .catch((err) => {
                if (!cancelled) {
                    setError(
                        err instanceof ApiError
                            ? err.message
                            : 'Unable to load metric history.',
                    );
                }
            })
            .finally(() => {
                if (!cancelled) setCompletedQueryKey(queryKey);
            });

        return () => {
            cancelled = true;
        };
    }, [serverId, range]);

    const selected = servers.find((server) => server.id === serverId);
    const loading =
        serversLoading ||
        (!!serverId && completedQueryKey !== `${serverId}:${range}`);
    const latestCpu = metrics.find((metric) => metric.cpuUsage !== null);
    const latestRam = metrics.find((metric) => metric.ramUsage !== null);
    const latestAvailability = metrics.find(
        (metric) => metric.available !== null,
    );
    const hasUsageMetrics = metrics.some(
        (metric) => metric.cpuUsage !== null || metric.ramUsage !== null,
    );
    const chartMetrics = [...metrics].reverse();
    const availability = latestAvailability?.available;

    return (
        <>
            <PageHeader
                title="Monitoring"
                description="EC2 CPU, RAM, and availability history"
                action={
                    <div className="toolbar">
                        <select
                            className="search-input"
                            style={{ width: 210 }}
                            aria-label="Server"
                            value={serverId}
                            onChange={(event) => {
                                setError('');
                                setServerId(event.target.value);
                            }}
                        >
                            <option value="">Select EC2 instance</option>
                            {servers.map((server) => (
                                <option key={server.id} value={server.id}>
                                    {server.instanceId || server.provider} · {server.region}
                                </option>
                            ))}
                        </select>
                        <select
                            className="search-input"
                            style={{ width: 130 }}
                            aria-label="Time range"
                            value={range}
                            onChange={(event) => {
                                setError('');
                                setRange(event.target.value);
                            }}
                        >
                            <option value="1h">Last hour</option>
                            <option value="24h">Last 24 hours</option>
                            <option value="7d">Last 7 days</option>
                        </select>
                    </div>
                }
            />
            {loading ? (
                <LoadingState />
            ) : error ? (
                <ErrorState message={error} />
            ) : !serverId ? (
                <Card>
                    <EmptyState
                        title="No EC2 instances available"
                        text="Register an EC2 instance with its AWS region and instance ID."
                    />
                </Card>
            ) : (
                <>
                    <div className="metric-grid">
                        <Card className="metric-card">
                            <div className="metric-card-top">
                                <span>Latest CPU</span>
                            </div>
                            <strong>
                                {latestCpu && latestCpu.cpuUsage !== null
                                    ? `${latestCpu.cpuUsage.toFixed(1)}%`
                                    : '—'}
                            </strong>
                            <small>
                                {latestCpu
                                    ? new Date(latestCpu.timestamp).toLocaleString()
                                    : 'No CPU sample'}
                            </small>
                        </Card>
                        <Card className="metric-card">
                            <div className="metric-card-top">
                                <span>Latest RAM</span>
                            </div>
                            <strong>
                                {latestRam && latestRam.ramUsage !== null
                                    ? `${latestRam.ramUsage.toFixed(1)}%`
                                    : '—'}
                            </strong>
                            <small>
                                {latestRam
                                    ? new Date(latestRam.timestamp).toLocaleString()
                                    : 'Requires CloudWatch Agent'}
                            </small>
                        </Card>
                        <Card className="metric-card">
                            <div className="metric-card-top">
                                <span>EC2 status</span>
                            </div>
                            <strong>
                                {availability === undefined
                                    ? 'Unknown'
                                    : availability
                                      ? 'Up'
                                      : 'Down'}
                            </strong>
                            <small>
                                {latestAvailability
                                    ? new Date(
                                          latestAvailability.timestamp,
                                      ).toLocaleString()
                                    : 'No EC2 status sample'}
                            </small>
                        </Card>
                        <Card className="metric-card">
                            <div className="metric-card-top">
                                <span>Samples</span>
                            </div>
                            <strong>{metrics.length}</strong>
                            <small>{range}</small>
                        </Card>
                    </div>
                    <Card className="chart-card">
                        <div className="card-header">
                            <h2>Metric history</h2>
                            <Status
                                value={
                                    availability === undefined
                                        ? 'Status unknown'
                                        : availability
                                          ? 'Available'
                                          : 'Unavailable'
                                }
                                tone={
                                    availability === undefined
                                        ? 'gray'
                                        : availability
                                          ? 'green'
                                          : 'red'
                                }
                            />
                        </div>
                        {hasUsageMetrics ? (
                            <div className="chart-wrap">
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={chartMetrics}>
                                        <defs>
                                            <linearGradient
                                                id="cpu"
                                                x1="0"
                                                y1="0"
                                                x2="0"
                                                y2="1"
                                            >
                                                <stop
                                                    offset="5%"
                                                    stopColor="#1f8f5f"
                                                    stopOpacity={0.28}
                                                />
                                                <stop
                                                    offset="95%"
                                                    stopColor="#1f8f5f"
                                                    stopOpacity={0}
                                                />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid
                                            stroke="#edf1ee"
                                            vertical={false}
                                        />
                                        <XAxis
                                            dataKey="timestamp"
                                            tickFormatter={(value) =>
                                                new Date(value).toLocaleTimeString(
                                                    [],
                                                    {
                                                        hour: '2-digit',
                                                        minute: '2-digit',
                                                    },
                                                )
                                            }
                                            tick={{
                                                fontSize: 11,
                                                fill: '#68766f',
                                            }}
                                            axisLine={false}
                                        />
                                        <YAxis
                                            domain={[0, 100]}
                                            tick={{
                                                fontSize: 11,
                                                fill: '#68766f',
                                            }}
                                            axisLine={false}
                                        />
                                        <Tooltip
                                            labelFormatter={(value) =>
                                                new Date(
                                                    String(value),
                                                ).toLocaleString()
                                            }
                                        />
                                        <Area
                                            type="monotone"
                                            dataKey="cpuUsage"
                                            name="CPU"
                                            stroke="#1f8f5f"
                                            fill="url(#cpu)"
                                            connectNulls={false}
                                        />
                                        <Area
                                            type="monotone"
                                            dataKey="ramUsage"
                                            name="RAM"
                                            stroke="#3f7185"
                                            fill="#dfeaf0"
                                            connectNulls={false}
                                        />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        ) : (
                            <EmptyState
                                title="No CloudWatch metric samples"
                                text={`Check the EC2 instance, region, AWS permissions, and CloudWatch Agent configuration.${selected ? ` Selected instance: ${selected.instanceId || 'ID missing'}.` : ''}`}
                            />
                        )}
                    </Card>
                </>
            )}
        </>
    );
}
