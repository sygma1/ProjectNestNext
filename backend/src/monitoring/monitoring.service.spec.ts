import { Prisma } from '@prisma/client';
import { AlertsService } from '../alerts/alerts.service';
import { PrismaService } from '../prisma/prisma.service';
import { AwsMonitoringClients } from './aws-monitoring-clients';
import { MonitoringService, monitoringIntervalMs } from './monitoring.service';

describe('MonitoringService', () => {
  let service: MonitoringService;
  let prisma: {
    server: { findMany: jest.Mock; findUnique: jest.Mock };
    metric: { create: jest.Mock; findMany: jest.Mock; count: jest.Mock };
  };
  let alertsService: { evaluateMetric: jest.Mock };
  let cloudWatch: { getMetricData: jest.Mock };
  let ec2: { describeInstanceStatus: jest.Mock };
  let awsClients: { cloudWatch: jest.Mock; ec2: jest.Mock };

  beforeEach(() => {
    prisma = {
      server: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'server-id',
            instanceId: 'i-0123456789abcdef0',
            region: 'us-east-1',
          },
        ]),
        findUnique: jest.fn().mockResolvedValue({ id: 'server-id' }),
      },
      metric: {
        create: jest.fn().mockResolvedValue({
          id: 'metric-id',
          serverId: 'server-id',
          cpuUsage: 40,
          ramUsage: 60,
          available: true,
          timestamp: new Date('2026-12-28T10:00:00Z'),
        }),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    alertsService = { evaluateMetric: jest.fn().mockResolvedValue(undefined) };
    cloudWatch = {
      getMetricData: jest.fn().mockResolvedValue({
        MetricDataResults: [
          {
            Id: 'cpu_0',
            StatusCode: 'Complete',
            Timestamps: [new Date('2026-12-28T10:00:00Z')],
            Values: [40],
          },
          {
            Id: 'ram_0',
            StatusCode: 'Complete',
            Timestamps: [new Date('2026-12-28T10:00:00Z')],
            Values: [60],
          },
        ],
      }),
    };
    ec2 = {
      describeInstanceStatus: jest.fn().mockResolvedValue({
        InstanceStatuses: [
          {
            InstanceId: 'i-0123456789abcdef0',
            InstanceState: { Name: 'running' },
            InstanceStatus: { Status: 'ok' },
            SystemStatus: { Status: 'ok' },
          },
        ],
      }),
    };
    awsClients = {
      cloudWatch: jest.fn().mockReturnValue(cloudWatch),
      ec2: jest.fn().mockReturnValue(ec2),
    };
    service = new MonitoringService(
      prisma as unknown as PrismaService,
      alertsService as unknown as AlertsService,
      awsClients as unknown as AwsMonitoringClients,
    );
  });

  it('stores CloudWatch CPU/RAM values and current EC2 status', async () => {
    await expect(service.collectMetrics()).resolves.toBe(2);

    expect(prisma.server.findMany).toHaveBeenCalledWith({
      where: { instanceId: { not: null } },
      select: { id: true, instanceId: true, region: true },
    });
    expect(awsClients.cloudWatch).toHaveBeenCalledWith('us-east-1');
    expect(cloudWatch.getMetricData).toHaveBeenCalledWith(
      expect.objectContaining({
        MetricDataQueries: expect.arrayContaining([
          expect.objectContaining({
            Id: 'cpu_0',
            MetricStat: expect.objectContaining({
              Metric: expect.objectContaining({
                Namespace: 'AWS/EC2',
                MetricName: 'CPUUtilization',
              }),
            }),
          }),
          expect.objectContaining({
            Id: 'ram_0',
            MetricStat: expect.objectContaining({
              Metric: expect.objectContaining({
                Namespace: 'CWAgent',
                MetricName: 'mem_used_percent',
              }),
            }),
          }),
        ]),
      }),
    );
    expect(ec2.describeInstanceStatus).toHaveBeenCalledWith({
      InstanceIds: ['i-0123456789abcdef0'],
      IncludeAllInstances: true,
    });
    expect(prisma.metric.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        serverId: 'server-id',
        cpuUsage: 40,
        ramUsage: 60,
        available: null,
        timestamp: new Date('2026-12-28T10:00:00Z'),
      }),
    });
    expect(alertsService.evaluateMetric).toHaveBeenCalledWith(
      expect.objectContaining({ cpuUsage: 40, ramUsage: 60 }),
    );
  });

  it('stores missing agent metrics as null instead of inventing RAM readings', async () => {
    cloudWatch.getMetricData.mockResolvedValue({
      MetricDataResults: [
        {
          Id: 'cpu_0',
          StatusCode: 'Complete',
          Timestamps: [new Date('2026-12-28T10:00:00Z')],
          Values: [40],
        },
      ],
    });
    ec2.describeInstanceStatus.mockResolvedValue({ InstanceStatuses: [] });

    await expect(service.collectMetrics()).resolves.toBe(1);

    expect(prisma.metric.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        cpuUsage: 40,
        ramUsage: null,
        available: null,
      }),
    });
  });

  it('keeps simultaneous metric timestamps separate for different instances', async () => {
    prisma.server.findMany.mockResolvedValue([
      {
        id: 'server-id',
        instanceId: 'i-0123456789abcdef0',
        region: 'us-east-1',
      },
      {
        id: 'other-server-id',
        instanceId: 'i-0123456789abcdef1',
        region: 'us-east-1',
      },
    ]);
    cloudWatch.getMetricData.mockResolvedValue({
      MetricDataResults: [
        {
          Id: 'cpu_0',
          StatusCode: 'Complete',
          Timestamps: [new Date('2026-12-28T10:00:00Z')],
          Values: [40],
        },
        {
          Id: 'cpu_1',
          StatusCode: 'Complete',
          Timestamps: [new Date('2026-12-28T10:00:00Z')],
          Values: [20],
        },
      ],
    });
    ec2.describeInstanceStatus.mockResolvedValue({ InstanceStatuses: [] });

    await expect(service.collectMetrics()).resolves.toBe(2);
    expect(prisma.metric.create).toHaveBeenNthCalledWith(1, {
      data: expect.objectContaining({ serverId: 'server-id', cpuUsage: 40 }),
    });
    expect(prisma.metric.create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({
        serverId: 'other-server-id',
        cpuUsage: 20,
      }),
    });
  });

  it('skips duplicate CloudWatch samples but still logs no duplicate alerts', async () => {
    const duplicate = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['serverId', 'timestamp'] },
      },
    );
    prisma.metric.create.mockRejectedValue(duplicate);
    ec2.describeInstanceStatus.mockResolvedValue({ InstanceStatuses: [] });

    await expect(service.collectMetrics()).resolves.toBe(0);
    expect(alertsService.evaluateMetric).not.toHaveBeenCalled();
  });

  it('uses a CloudWatch-compatible interval and validates its bounds', () => {
    expect(monitoringIntervalMs('')).toBe(300_000);
    expect(monitoringIntervalMs('60000')).toBe(60_000);
    expect(() => monitoringIntervalMs('30000')).toThrow(
      'MONITORING_INTERVAL_MS must be an integer between 60000 and 86400000',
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
