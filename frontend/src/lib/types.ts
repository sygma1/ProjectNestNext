export type Role = 'Admin' | 'DevOps' | 'Viewer';
export type ServerStatus = 'Active' | 'Stopped' | 'Provisioning' | 'Error';
export type ApplicationStatus = 'Active' | 'Stopped' | 'Deploying' | 'Error';
export type AlertMetric = 'CPU' | 'RAM';
export type AlertSeverity = 'Info' | 'Warning' | 'Critical';

export interface AuthUser {
    id: string;
    email: string;
    role: Role;
    teamId: string | null;
    displayName?: string | null;
}

export interface Paginated<T> {
    data: T[];
    meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface Team {
    id: string;
    name: string;
    _count?: { users: number; projects: number };
}

export interface Project {
    id: string;
    name: string;
    environment: string;
    teamId: string;
    team?: Team;
}

export interface Server {
    id: string;
    name: string;
    provider: string;
    instanceId: string | null;
    region: string;
    cpu: number;
    ram: number;
    storage: number;
    ip: string;
    status: ServerStatus;
    projectId: string;
    project?: Project;
    applications?: Application[];
}

export interface Application {
    id: string;
    name: string;
    version: string;
    environment: string;
    status: ApplicationStatus;
    serverId: string;
    server?: Server;
}

export interface Metric {
    id: string;
    cpuUsage: number | null;
    ramUsage: number | null;
    available: boolean | null;
    timestamp: string;
    serverId: string;
}

export interface AlertRule {
    id: string;
    serverId: string;
    metric: AlertMetric;
    threshold: number;
    severity: AlertSeverity;
    enabled: boolean;
    server?: Server;
}

export interface Incident {
    id: string;
    message: string;
    alertId: string;
    severity: AlertSeverity;
    triggeredAt: string;
    resolvedAt: string | null;
    alert?: AlertRule;
}

export interface DashboardSummary {
    counts: {
        users: number;
        teams: number;
        projects: number;
        servers: number;
        activeServers: number;
        applications: number;
    };
    metrics: {
        samples: number;
        averageCpu: number | null;
        averageRam: number | null;
        availabilityPercent: number | null;
        from: string;
        to: string;
    };
    alerts: {
        total: number;
        enabled: number;
        incidents: { total: number; open: number; resolved: number; bySeverity: Record<string, number> };
    };
}

export interface MetricBucket {
    timestamp: string;
    averageCpu: number | null;
    averageRam: number | null;
    availabilityPercent: number | null;
    samples: number;
}
