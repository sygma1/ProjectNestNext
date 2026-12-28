import { AlertsService } from '../alerts/alerts.service';
import { PrismaService } from '../prisma/prisma.service';
import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  let service: DashboardService;
  let prisma: {
    user: { count: jest.Mock };
    team: { count: jest.Mock };
    project: { count: jest.Mock };
    server: { count: jest.Mock };
    application: { count: jest.Mock };
    alert: { count: jest.Mock };
    metric: { aggregate: jest.Mock; count: jest.Mock; findMany: jest.Mock };
  };
  let alerts: { summarize: jest.Mock };

  beforeEach(() => {
    prisma = {
      user: { count: jest.fn().mockResolvedValue(3) },
      team: { count: jest.fn().mockResolvedValue(2) },
      project: { count: jest.fn().mockResolvedValue(4) },
      server: {
        count: jest.fn().mockResolvedValueOnce(5).mockResolvedValueOnce(3),
      },
      application: { count: jest.fn().mockResolvedValue(6) },
      alert: {
        count: jest.fn().mockResolvedValueOnce(4).mockResolvedValueOnce(3),
      },
      metric: {
        aggregate: jest.fn().mockResolvedValue({
          _avg: { cpuUsage: 42, ramUsage: 68 },
          _count: { _all: 10 },
        }),
        count: jest.fn().mockResolvedValueOnce(9).mockResolvedValueOnce(10),
        findMany: jest.fn().mockResolvedValue([
          {
            timestamp: new Date('2026-11-29T23:00:00Z'),
            cpuUsage: 40,
            ramUsage: 60,
            available: true,
          },
        ]),
      },
    };
    alerts = {
      summarize: jest.fn().mockResolvedValue({
        total: 2,
        open: 1,
        resolved: 1,
        bySeverity: { Info: 0, Warning: 2, Critical: 0 },
      }),
    };
    service = new DashboardService(
      prisma as unknown as PrismaService,
      alerts as unknown as AlertsService,
    );
  });

  it('aggregates global resource counts and filtered monitoring KPIs', async () => {
    const result = await service.summary({});
    expect(result.counts).toEqual({
      users: 3,
      teams: 2,
      projects: 4,
      servers: 5,
      activeServers: 3,
      applications: 6,
    });
    expect(result.metrics).toMatchObject({
      samples: 10,
      averageCpu: 42,
      averageRam: 68,
      availabilityPercent: 90,
    });
    expect(result.alerts.incidents).toMatchObject({ open: 1, total: 2 });
  });

  it('returns bucketed chart data from a bounded sample set', async () => {
    const result = await service.metricSeries({});
    expect(prisma.metric.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 1000 }),
    );
    expect(result.data).toHaveLength(1);
    expect(result.data[0]).toMatchObject({
      averageCpu: 40,
      averageRam: 60,
      availabilityPercent: 100,
      samples: 1,
    });
  });

  it('keeps unavailable CloudWatch values null in chart buckets', async () => {
    prisma.metric.findMany.mockResolvedValue([
      {
        timestamp: new Date(),
        cpuUsage: null,
        ramUsage: null,
        available: null,
      },
    ]);

    const result = await service.metricSeries({});

    expect(result.data[0]).toMatchObject({
      averageCpu: null,
      averageRam: null,
      availabilityPercent: null,
      samples: 1,
    });
  });
});
