'use client';

import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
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
    const [allMetrics, setAllMetrics] = useState<Metric[]>([]);
    const [range, setRange] = useState('24h');
    const [serversLoading, setServersLoading] = useState(true);
    const [completedQueryKey, setCompletedQueryKey] = useState('');
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');

    useEffect(() => {
        let cancelled = false;
        api<Paginated<Server>>('/servers?page=1&limit=100')
            .then((result) => {
                if (cancelled) return;
                setServers(result.data);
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
        if (serversLoading) return;
        let cancelled = false;
        const queryKey = `${serverId || 'all'}:${range}`;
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

        const loadMetrics = serverId
            ? api<Paginated<Metric>>(
                  `/monitoring/servers/${serverId}/metrics?${query}`,
              ).then((result) => {
                  if (!cancelled) setMetrics(result.data);
              })
            : servers.length
              ? Promise.all(
                    servers.map((server) =>
                        api<Paginated<Metric>>(
                            `/monitoring/servers/${server.id}/metrics?${query}`,
                        ).then((result) => result.data),
                    ),
                ).then((results) => {
                    if (!cancelled) {
                        setAllMetrics(
                            results
                                .flat()
                                .sort(
                                    (a, b) =>
                                        new Date(b.timestamp).getTime() -
                                        new Date(a.timestamp).getTime(),
                                ),
                        );
                    }
                })
              : Promise.resolve().then(() => {
                    if (!cancelled) setAllMetrics([]);
                });

        loadMetrics
            .then(() => {
                if (!cancelled) {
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
    }, [serverId, range, servers, serversLoading]);

    const selected = servers.find((server) => server.id === serverId);
    const loading =
        serversLoading ||
        completedQueryKey !== `${serverId || 'all'}:${range}`;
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
    const latestByServer = new Map<string, Metric>();
    allMetrics.forEach((metric) => {
        if (!latestByServer.has(metric.serverId)) {
            latestByServer.set(metric.serverId, metric);
        }
    });
    const latestServerMetrics = Array.from(latestByServer.values());
    const cpuValues = latestServerMetrics
        .map((metric) => metric.cpuUsage)
        .filter((value): value is number => value !== null);
    const ramValues = latestServerMetrics
        .map((metric) => metric.ramUsage)
        .filter((value): value is number => value !== null);
    const averageCpu = cpuValues.length
        ? cpuValues.reduce((sum, value) => sum + value, 0) / cpuValues.length
        : null;
    const averageRam = ramValues.length
        ? ramValues.reduce((sum, value) => sum + value, 0) / ramValues.length
        : null;
    const availableServers = latestServerMetrics.filter(
        (metric) => metric.available === true,
    ).length;
    const normalizedSearch = search.trim().toLowerCase();
    const filteredServers = servers.filter((server) =>
        `${server.name} ${server.instanceId || ''} ${server.region} ${server.project?.name || ''}`
            .toLowerCase()
            .includes(normalizedSearch),
    );

    return (
        <>
            <PageHeader
                title="Monitoring"
                description="EC2 CPU, RAM, and availability history"
                action={
                    <div className="toolbar">
                        {serverId && (
                            <button
                                className="button secondary"
                                onClick={() => {
                                    setError('');
                                    setServerId('');
                                }}
                            >
                                All instances
                            </button>
                        )}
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
                servers.length ? (
                    <>
                        <div className="metric-grid">
                            <Card className="metric-card">
                                <div className="metric-card-top">
                                    <span>Monitored instances</span>
                                </div>
                                <strong>{servers.length}</strong>
                                <small>{range}</small>
                            </Card>
                            <Card className="metric-card">
                                <div className="metric-card-top">
                                    <span>Average latest CPU</span>
                                </div>
                                <strong>
                                    {averageCpu === null
                                        ? '—'
                                        : `${averageCpu.toFixed(1)}%`}
                                </strong>
                                <small>Across instances with CPU data</small>
                            </Card>
                            <Card className="metric-card">
                                <div className="metric-card-top">
                                    <span>Average latest RAM</span>
                                </div>
                                <strong>
                                    {averageRam === null
                                        ? '—'
                                        : `${averageRam.toFixed(1)}%`}
                                </strong>
                                <small>Requires CloudWatch Agent</small>
                            </Card>
                            <Card className="metric-card">
                                <div className="metric-card-top">
                                    <span>Instances available</span>
                                </div>
                                <strong>
                                    {availableServers}/{servers.length}
                                </strong>
                                <small>Latest EC2 status sample</small>
                            </Card>
                        </div>
                        <Card>
                            <div className="card-header">
                                <h2>All monitored instances</h2>
                                <div className="toolbar">
                                    <Search size={16} color="#68766f" />
                                    <input
                                        className="search-input"
                                        aria-label="Search monitored servers"
                                        placeholder="Search servers"
                                        value={search}
                                        onChange={(event) =>
                                            setSearch(event.target.value)
                                        }
                                    />
                                    <Status
                                        value={`${filteredServers.length} instances`}
                                        tone="green"
                                    />
                                </div>
                            </div>
                            <div className="table-wrap">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Instance</th>
                                            <th>Region</th>
                                            <th>CPU</th>
                                            <th>RAM</th>
                                            <th>Status</th>
                                            <th>Last sample</th>
                                            <th>Details</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredServers.map((server) => {
                                            const latest =
                                                latestByServer.get(server.id);
                                            return (
                                                <tr
                                                    key={server.id}
                                                    className="clickable-row"
                                                    onClick={() =>
                                                        setServerId(server.id)
                                                    }
                                                >
                                                    <td>
                                                        {server.name}
                                                    </td>
                                                    <td>{server.region}</td>
                                                    <td>
                                                        {latest?.cpuUsage ===
                                                            null ||
                                                        latest?.cpuUsage ===
                                                            undefined
                                                            ? '—'
                                                            : `${latest.cpuUsage.toFixed(1)}%`}
                                                    </td>
                                                    <td>
                                                        {latest?.ramUsage ===
                                                            null ||
                                                        latest?.ramUsage ===
                                                            undefined
                                                            ? '—'
                                                            : `${latest.ramUsage.toFixed(1)}%`}
                                                    </td>
                                                    <td>
                                                        {latest?.available ===
                                                        undefined
                                                            ? 'Unknown'
                                                            : latest.available
                                                              ? 'Up'
                                                              : 'Down'}
                                                    </td>
                                                    <td>
                                                        {latest
                                                            ? new Date(
                                                                  latest.timestamp,
                                                              ).toLocaleString()
                                                            : 'No samples'}
                                                    </td>
                                                    <td>
                                                        <button
                                                            className="button secondary"
                                                            onClick={() =>
                                                                setServerId(
                                                                    server.id,
                                                                )
                                                            }
                                                        >
                                                            View details
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </Card>
                    </>
                ) : (
                    <Card>
                        <EmptyState
                            title="No EC2 instances available"
                            text="Register an EC2 instance with its AWS region and instance ID."
                        />
                    </Card>
                )
            ) : (
                <div className="detailed-layout">
                    {servers.length > 1 && (
                    <Card className="server-switch">
                        <div className="card-header">
                            <h2>Switch monitored instance</h2>
                            <span className="status status-gray">
                                {servers.length} instances
                            </span>
                        </div>
                        <div className="card-body">
                            <div className="toolbar" style={{ flexWrap: 'wrap' }}>
                                {filteredServers.map((server) => (
                                    <button
                                        key={server.id}
                                        className={
                                            server.id === serverId
                                                ? 'button primary'
                                                : 'button secondary'
                                        }
                                        onClick={() => {
                                            setError('');
                                            setServerId(server.id);
                                        }}
                                    >
                                        {server.name} · {server.region}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </Card>
                    )}
                    <Card className="server-details">
                        <div className="card-header">
                            <h2>Server details</h2>
                            <Status
                                value={selected?.status || 'Unknown'}
                                tone={
                                    selected?.status === 'Active'
                                        ? 'green'
                                        : selected?.status === 'Error'
                                          ? 'red'
                                          : 'gray'
                                }
                            />
                        </div>
                        <div className="card-body">
                            <div className="detail-grid">
                                <div className="detail-item">
                                    <span>Name</span>
                                    <strong>{selected?.name || '—'}</strong>
                                </div>
                                <div className="detail-item">
                                    <span>EC2 instance ID</span>
                                    <strong>
                                        {selected?.instanceId || '—'}
                                    </strong>
                                </div>
                                <div className="detail-item">
                                    <span>Region</span>
                                    <strong>{selected?.region || '—'}</strong>
                                </div>
                                <div className="detail-item">
                                    <span>Project</span>
                                    <strong>
                                        {selected?.project?.name ||
                                            'No project'}
                                    </strong>
                                </div>
                                <div className="detail-item">
                                    <span>Provider</span>
                                    <strong>
                                        {selected?.provider || '—'}
                                    </strong>
                                </div>
                                <div className="detail-item">
                                    <span>Resources</span>
                                    <strong>
                                        {selected
                                            ? `${selected.cpu} vCPU · ${selected.ram} GB RAM · ${selected.storage} GB storage`
                                            : '—'}
                                    </strong>
                                </div>
                                <div className="detail-item">
                                    <span>Private IP</span>
                                    <strong>{selected?.ip || '—'}</strong>
                                </div>
                            </div>
                        </div>
                    </Card>
                    <div className="metric-grid detailed-metrics">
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
                    <Card className="chart-card detailed-chart">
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
                                text={`Check the EC2 instance, region, AWS permissions, and CloudWatch Agent configuration.${selected ? ` Selected instance: ${selected.name}.` : ''}`}
                            />
                        )}
                    </Card>
                </div>
            )}
        </>
    );
}
