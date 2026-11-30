import { ServerStatus } from '@prisma/client';
import { AlertsService } from '../alerts/alerts.service';
import { PrismaService } from '../prisma/prisma.service';
import { MonitoringService, monitoringIntervalMs } from './monitoring.service';

describe('MonitoringService', () => {
  let service: MonitoringService;
  let prisma: {
    server: { findMany: jest.Mock; findUnique: jest.Mock };
    metric: { create: jest.Mock; findMany: jest.Mock; count: jest.Mock };
  };
  let alertsService: { evaluateMetric: jest.Mock };

  beforeEach(() => {
    prisma = {
      server: {
        findMany: jest.fn().mockResolvedValue([{ id: 'server-id' }]),
        findUnique: jest.fn().mockResolvedValue({ id: 'server-id' }),
      },
      metric: {
        create: jest.fn().mockResolvedValue({
          id: 'metric-id',
          serverId: 'server-id',
          cpuUsage: 40,
          ramUsage: 60,
          available: true,
          timestamp: new Date(),
        }),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    alertsService = { evaluateMetric: jest.fn().mockResolvedValue(undefined) };
    service = new MonitoringService(
      prisma as unknown as PrismaService,
      alertsService as unknown as AlertsService,
    );
  });

  it('collects simulated readings only for active servers and evaluates rules', async () => {
    await expect(service.collectMetrics()).resolves.toBe(1);
    expect(prisma.server.findMany).toHaveBeenCalledWith({
      where: { status: ServerStatus.Active },
      select: { id: true },
    });
    expect(prisma.metric.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ serverId: 'server-id' }),
    });
    expect(alertsService.evaluateMetric).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'metric-id' }),
    );
  });

  it('uses the configured collection interval and validates its bounds', () => {
    expect(monitoringIntervalMs(undefined)).toBe(60_000);
    expect(monitoringIntervalMs('30000')).toBe(30_000);
    expect(() => monitoringIntervalMs('999')).toThrow(
      'MONITORING_INTERVAL_MS must be an integer between 1000 and 86400000',
    );
  });

  it('returns paginated metric history for a valid server', async () => {
    const data = [{ id: 'metric-id' }];
    prisma.metric.findMany.mockResolvedValue(data);
    prisma.metric.count.mockResolvedValue(1);

    await expect(
      service.findMetrics('server-id', { page: 1, limit: 10 }),
    ).resolves.toEqual({
      data,
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
    expect(prisma.metric.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          serverId: 'server-id',
          timestamp: expect.objectContaining({
            gte: expect.any(Date),
            lte: expect.any(Date),
          }),
        },
        take: 10,
      }),
    );
  });
});
