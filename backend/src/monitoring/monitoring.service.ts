import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ServerStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AlertsService } from '../alerts/alerts.service';
import { QueryMetricsDto } from './dto/query-metrics.dto';
import { getQueryRange } from './query-range';

const DEFAULT_INTERVAL_MS = 60_000;

export function monitoringIntervalMs(
  value = process.env.MONITORING_INTERVAL_MS,
): number {
  if (value === undefined || value === '') return DEFAULT_INTERVAL_MS;
  const interval = Number(value);
  if (
    !Number.isInteger(interval) ||
    interval < 1_000 ||
    interval > 86_400_000
  ) {
    throw new Error(
      'MONITORING_INTERVAL_MS must be an integer between 1000 and 86400000',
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
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.collectMetrics().catch((error: unknown) => {
        this.logger.error('Scheduled metric collection failed', error);
      });
    }, monitoringIntervalMs());
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async collectMetrics(): Promise<number> {
    if (this.collecting) return 0;
    this.collecting = true;
    try {
      const servers = await this.prisma.server.findMany({
        where: { status: ServerStatus.Active },
        select: { id: true },
      });
      for (const server of servers) {
        const metric = await this.prisma.metric.create({
          data: {
            serverId: server.id,
            cpuUsage: Math.round(Math.random() * 10_000) / 100,
            ramUsage: Math.round(Math.random() * 10_000) / 100,
            available: Math.random() >= 0.02,
          },
        });
        if (metric.available) {
          await this.alertsService.evaluateMetric(metric);
        }
      }
      return servers.length;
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
}
