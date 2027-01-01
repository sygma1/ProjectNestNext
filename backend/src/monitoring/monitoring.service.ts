import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { MetricDataQuery } from '@aws-sdk/client-cloudwatch';
import type { InstanceStatus as Ec2InstanceStatus } from '@aws-sdk/client-ec2';
import { PrismaService } from '../prisma/prisma.service';
import { AlertsService } from '../alerts/alerts.service';
import { QueryMetricsDto } from './dto/query-metrics.dto';
import { getQueryRange } from './query-range';
import { AwsMonitoringClients } from './aws-monitoring-clients';

const DEFAULT_INTERVAL_MS = 300_000;
const MIN_INTERVAL_MS = 60_000;
const METRIC_PERIOD_SECONDS = 300;
const METRIC_PERIOD_MS = METRIC_PERIOD_SECONDS * 1_000;
const METRIC_LOOKBACK_MS = 15 * 60_000;
const INSTANCE_BATCH_SIZE = 100;

type MetricValueKey = 'cpuUsage' | 'ramUsage';

interface Ec2Server {
  id: string;
  region: string;
  instanceId: string;
}

interface MetricSample {
  serverId: string;
  timestamp: Date;
  cpuUsage: number | null;
  ramUsage: number | null;
  available: boolean | null;
}

interface MetricQueryTarget {
  serverId: string;
  key: MetricValueKey;
}

export function monitoringIntervalMs(
  value = process.env.MONITORING_INTERVAL_MS,
): number {
  if (value === undefined || value === '') return DEFAULT_INTERVAL_MS;
  const interval = Number(value);
  if (
    !Number.isInteger(interval) ||
    interval < MIN_INTERVAL_MS ||
    interval > 86_400_000
  ) {
    throw new Error(
      'MONITORING_INTERVAL_MS must be an integer between 60000 and 86400000',
    );
  }
  return interval;
}

@Injectable()
export class MonitoringService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MonitoringService.name);
  private timer?: ReturnType<typeof setInterval>;
  private collecting = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly alertsService: AlertsService,
    private readonly awsClients: AwsMonitoringClients,
  ) {}

  onModuleInit(): void {
    if (process.env.MONITORING_COLLECTOR_ENABLED !== 'true') return;

    void this.collectMetrics().catch((error: unknown) => {
      this.logger.error('Initial EC2 metric collection failed', error);
    });
    this.timer = setInterval(() => {
      void this.collectMetrics().catch((error: unknown) => {
        this.logger.error('Scheduled EC2 metric collection failed', error);
      });
    }, monitoringIntervalMs());
    if (process.env.MONITORING_WORKER !== 'true') {
      this.timer.unref?.();
    }
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async collectMetrics(): Promise<number> {
    if (this.collecting) return 0;
    this.collecting = true;
    try {
      const registeredServers = await this.prisma.server.findMany({
        where: { instanceId: { not: null } },
        select: { id: true, instanceId: true, region: true },
      });
      const servers = registeredServers.filter(
        (server): server is Ec2Server => server.instanceId !== null,
      );
      const serversByRegion = new Map<string, Ec2Server[]>();
      for (const server of servers) {
        const regionalServers = serversByRegion.get(server.region) ?? [];
        regionalServers.push(server);
        serversByRegion.set(server.region, regionalServers);
      }

      let inserted = 0;
      for (const [region, regionalServers] of serversByRegion) {
        for (let offset = 0; offset < regionalServers.length; offset += INSTANCE_BATCH_SIZE) {
          const batch = regionalServers.slice(offset, offset + INSTANCE_BATCH_SIZE);
          try {
            inserted += await this.collectBatch(region, batch);
          } catch (error) {
            this.logger.error(
              `Failed to persist EC2 metrics in ${region}`,
              error,
            );
          }
        }
      }
      return inserted;
    } finally {
      this.collecting = false;
    }
  }

  async findMetrics(serverId: string, query: QueryMetricsDto) {
    const server = await this.prisma.server.findUnique({
      where: { id: serverId },
      select: { id: true },
    });
    if (!server) throw new NotFoundException(`Server ${serverId} not found`);

    const page = query.page ?? 1;
    const limit = query.limit ?? 100;
    const timestamp = getQueryRange(query.from, query.to);
    const where = { serverId, timestamp };
    const [data, total] = await Promise.all([
      this.prisma.metric.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { timestamp: 'desc' },
      }),
      this.prisma.metric.count({ where }),
    ]);
    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  private async collectBatch(
    region: string,
    servers: Ec2Server[],
  ): Promise<number> {
    const collectedAt = new Date();
    let metricSamples: MetricSample[] = [];
    try {
      metricSamples = await this.fetchCloudWatchMetrics(
        region,
        servers,
        collectedAt,
      );
    } catch (error) {
      this.logger.error(
        `CloudWatch metric request failed in ${region}`,
        error,
      );
    }

    let instanceStatuses = new Map<string, Ec2InstanceStatus>();
    try {
      instanceStatuses = await this.fetchInstanceStatuses(region, servers);
    } catch (error) {
      this.logger.error(
        `EC2 status request failed in ${region}`,
        error,
      );
    }

    const statusSamples = servers.flatMap((server): MetricSample[] => {
      const status = instanceStatuses.get(server.instanceId);
      return status
        ? [
            {
              serverId: server.id,
              timestamp: collectedAt,
              cpuUsage: null,
              ramUsage: null,
              available: this.availabilityFromStatus(status),
            },
          ]
        : [];
    });

    let inserted = 0;
    for (const sample of [...metricSamples, ...statusSamples]) {
      inserted += await this.persistSample(sample);
    }
    return inserted;
  }

  private async fetchCloudWatchMetrics(
    region: string,
    servers: Ec2Server[],
    now: Date,
  ): Promise<MetricSample[]> {
    const queryTargets = new Map<string, MetricQueryTarget>();
    const queries: MetricDataQuery[] = [];
    servers.forEach((server, index) => {
      const dimensions = [{ Name: 'InstanceId', Value: server.instanceId }];
      const cpuId = `cpu_${index}`;
      const ramId = `ram_${index}`;
      queryTargets.set(cpuId, { serverId: server.id, key: 'cpuUsage' });
      queryTargets.set(ramId, { serverId: server.id, key: 'ramUsage' });
      queries.push(
        {
          Id: cpuId,
          MetricStat: {
            Metric: {
              Namespace: 'AWS/EC2',
              MetricName: 'CPUUtilization',
              Dimensions: dimensions,
            },
            Period: METRIC_PERIOD_SECONDS,
            Stat: 'Average',
          },
          ReturnData: true,
        },
        {
          Id: ramId,
          MetricStat: {
            Metric: {
              Namespace: 'CWAgent',
              MetricName: 'mem_used_percent',
              Dimensions: dimensions,
            },
            Period: METRIC_PERIOD_SECONDS,
            Stat: 'Average',
          },
          ReturnData: true,
        },
      );
    });

    const samples = new Map<string, MetricSample>();
    const client = this.awsClients.cloudWatch(region);
    const startTime = new Date(
      Math.floor((now.getTime() - METRIC_LOOKBACK_MS) / METRIC_PERIOD_MS) *
        METRIC_PERIOD_MS,
    );
    let nextToken: string | undefined;
    do {
      const result = await client.getMetricData({
        MetricDataQueries: queries,
        StartTime: startTime,
        EndTime: now,
        ScanBy: 'TimestampAscending',
        ...(nextToken ? { NextToken: nextToken } : {}),
      });
      for (const metricResult of result.MetricDataResults ?? []) {
        const target = metricResult.Id
          ? queryTargets.get(metricResult.Id)
          : undefined;
        if (!target) continue;
        if (
          metricResult.StatusCode &&
          metricResult.StatusCode !== 'Complete' &&
          metricResult.StatusCode !== 'PartialData'
        ) {
          this.logger.warn(
            `CloudWatch returned ${metricResult.StatusCode} for ${metricResult.Id} in ${region}`,
          );
        }
        const timestamps = metricResult.Timestamps ?? [];
        const values = metricResult.Values ?? [];
        values.forEach((value, index) => {
          const timestamp = timestamps[index];
          if (!timestamp || !Number.isFinite(value)) return;
          const key = `${target.serverId}:${timestamp.getTime()}`;
          const sample = samples.get(key) ?? {
            serverId: target.serverId,
            timestamp,
            cpuUsage: null,
            ramUsage: null,
            available: null,
          };
          sample[target.key] = value;
          samples.set(key, sample);
        });
      }
      nextToken = result.NextToken;
    } while (nextToken);

    return [...samples.values()].sort(
      (left, right) => left.timestamp.getTime() - right.timestamp.getTime(),
    );
  }

  private async fetchInstanceStatuses(
    region: string,
    servers: Ec2Server[],
  ): Promise<Map<string, Ec2InstanceStatus>> {
    const result = await this.awsClients.ec2(region).describeInstanceStatus({
      InstanceIds: servers.map((server) => server.instanceId),
      IncludeAllInstances: true,
    });
    return new Map(
      (result.InstanceStatuses ?? [])
        .filter(
          (status): status is Ec2InstanceStatus & { InstanceId: string } =>
            Boolean(status.InstanceId),
        )
        .map((status) => [status.InstanceId, status]),
    );
  }

  private availabilityFromStatus(
    status: Ec2InstanceStatus,
  ): boolean | null {
    const state = status.InstanceState?.Name;
    if (state && state !== 'running') return false;
    if (
      status.InstanceStatus?.Status === 'impaired' ||
      status.SystemStatus?.Status === 'impaired'
    ) {
      return false;
    }
    if (
      state === 'running' &&
      status.InstanceStatus?.Status === 'ok' &&
      status.SystemStatus?.Status === 'ok'
    ) {
      return true;
    }
    return null;
  }

  private async persistSample(sample: MetricSample): Promise<number> {
    let metric;
    try {
      metric = await this.prisma.metric.create({ data: sample });
    } catch (error) {
      if (this.isDuplicateSample(error)) return 0;
      throw error;
    }

    if (metric.cpuUsage !== null || metric.ramUsage !== null) {
      await this.alertsService.evaluateMetric(metric);
    }
    return 1;
  }

  private isDuplicateSample(error: unknown): boolean {
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) ||
      error.code !== 'P2002'
    ) {
      return false;
    }
    const target = error.meta?.target;
    return (
      target === 'Metric_serverId_timestamp_key' ||
      (Array.isArray(target) &&
        target.includes('serverId') &&
        target.includes('timestamp'))
    );
  }
}
