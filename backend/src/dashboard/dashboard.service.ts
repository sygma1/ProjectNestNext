import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AlertsService } from '../alerts/alerts.service';
import { QueryIncidentsDto } from '../alerts/dto/query-incidents.dto';
import { PrismaService } from '../prisma/prisma.service';
import { getQueryRange } from '../monitoring/query-range';
import { DashboardQueryDto } from './dto/dashboard-query.dto';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly alertsService: AlertsService,
  ) {}

  async summary(query: DashboardQueryDto) {
    const timestamp = getQueryRange(query.from, query.to);
    const metricWhere: Prisma.MetricWhereInput = { timestamp };
    if (query.serverId) metricWhere.serverId = query.serverId;
    const incidentQuery: QueryIncidentsDto = {
      from: timestamp.gte.toISOString(),
      to: timestamp.lte.toISOString(),
      serverId: query.serverId,
    };
    const [
      users,
      teams,
      projects,
      servers,
      activeServers,
      applications,
      metrics,
      availableMetrics,
      knownAvailabilityMetrics,
      alerts,
      enabledAlerts,
      incidents,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.team.count(),
      this.prisma.project.count(),
      this.prisma.server.count(),
      this.prisma.server.count({ where: { status: 'Active' } }),
      this.prisma.application.count(),
      this.prisma.metric.aggregate({
        where: metricWhere,
        _avg: { cpuUsage: true, ramUsage: true },
        _count: { _all: true },
      }),
      this.prisma.metric.count({
        where: { ...metricWhere, available: true },
      }),
      this.prisma.metric.count({
        where: { ...metricWhere, available: { not: null } },
      }),
      this.prisma.alert.count({
        where: query.serverId ? { serverId: query.serverId } : {},
      }),
      this.prisma.alert.count({
        where: {
          enabled: true,
          ...(query.serverId ? { serverId: query.serverId } : {}),
        },
      }),
      this.alertsService.summarize(incidentQuery),
    ]);

    return {
      counts: { users, teams, projects, servers, activeServers, applications },
      metrics: {
        samples: metrics._count._all,
        averageCpu: metrics._avg.cpuUsage,
        averageRam: metrics._avg.ramUsage,
        availabilityPercent: knownAvailabilityMetrics
          ? (availableMetrics / knownAvailabilityMetrics) * 100
          : null,
        from: timestamp.gte,
        to: timestamp.lte,
      },
      alerts: { total: alerts, enabled: enabledAlerts, incidents },
    };
  }

  async metricSeries(query: DashboardQueryDto) {
    const timestamp = getQueryRange(query.from, query.to);
    const where: Prisma.MetricWhereInput = { timestamp };
    if (query.serverId) where.serverId = query.serverId;
    const samples = await this.prisma.metric.findMany({
      where,
      select: {
        timestamp: true,
        cpuUsage: true,
        ramUsage: true,
        available: true,
      },
      orderBy: { timestamp: 'desc' },
      take: 1000,
    });
    const bucketWidth = Math.max(
      60_000,
      Math.ceil((timestamp.lte.getTime() - timestamp.gte.getTime()) / 24),
    );
    const buckets = new Map<
      number,
      {
        cpu: number;
        cpuCount: number;
        ram: number;
        ramCount: number;
        available: number;
        availabilityCount: number;
        count: number;
      }
    >();
    for (const sample of samples) {
      const bucketIndex = Math.min(
        23,
        Math.floor(
          (sample.timestamp.getTime() - timestamp.gte.getTime()) / bucketWidth,
        ),
      );
      const start = timestamp.gte.getTime() + bucketIndex * bucketWidth;
      const bucket = buckets.get(start) ?? {
        cpu: 0,
        cpuCount: 0,
        ram: 0,
        ramCount: 0,
        available: 0,
        availabilityCount: 0,
        count: 0,
      };
      if (sample.cpuUsage !== null) {
        bucket.cpu += sample.cpuUsage;
        bucket.cpuCount += 1;
      }
      if (sample.ramUsage !== null) {
        bucket.ram += sample.ramUsage;
        bucket.ramCount += 1;
      }
      if (sample.available !== null) {
        bucket.available += Number(sample.available);
        bucket.availabilityCount += 1;
      }
      bucket.count += 1;
      buckets.set(start, bucket);
    }
    const data = [...buckets.entries()]
      .sort(([left], [right]) => left - right)
      .map(([start, bucket]) => ({
        timestamp: new Date(start),
        averageCpu: bucket.cpuCount ? bucket.cpu / bucket.cpuCount : null,
        averageRam: bucket.ramCount ? bucket.ram / bucket.ramCount : null,
        availabilityPercent: bucket.availabilityCount
          ? (bucket.available / bucket.availabilityCount) * 100
          : null,
        samples: bucket.count,
      }));
    return { data, sampledMetrics: samples.length, sampleLimit: 1000 };
  }
}
