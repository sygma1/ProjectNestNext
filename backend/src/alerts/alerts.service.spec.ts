import { AlertMetric, AlertSeverity, Prisma } from '@prisma/client';
import { validate } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAlertDto } from './dto/create-alert.dto';
import { AlertsService } from './alerts.service';

describe('AlertsService', () => {
  let service: AlertsService;
  let prisma: {
    alert: { findMany: jest.Mock };
    incident: { create: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      alert: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'alert-id',
            metric: AlertMetric.CPU,
            threshold: 80,
            severity: AlertSeverity.Warning,
          },
        ]),
      },
      incident: { create: jest.fn().mockResolvedValue({ id: 'incident-id' }) },
    };
    service = new AlertsService(prisma as unknown as PrismaService);
  });

  it('creates an incident for a breached enabled rule', async () => {
    await service.evaluateMetric({
      id: 'metric-id',
      serverId: 'server-id',
      cpuUsage: 90,
      ramUsage: 40,
      timestamp: new Date('2026-11-29T10:00:00Z'),
    });

    expect(prisma.incident.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        alertId: 'alert-id',
        activeKey: 'alert-id',
        severity: AlertSeverity.Warning,
        message: 'CPU usage 90.00% exceeded threshold 80%',
      }),
    });
  });

  it('does not open a second incident when the condition remains active', async () => {
    const duplicate = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: 'test', meta: { target: ['activeKey'] } },
    );
    prisma.incident.create
      .mockResolvedValueOnce({ id: 'incident-id' })
      .mockRejectedValueOnce(duplicate);
    const metric = {
      id: 'metric-id',
      serverId: 'server-id',
      cpuUsage: 90,
      ramUsage: 40,
      timestamp: new Date(),
    };

    await expect(service.evaluateMetric(metric)).resolves.toBeUndefined();
    await expect(service.evaluateMetric(metric)).resolves.toBeUndefined();
    expect(prisma.incident.create).toHaveBeenCalledTimes(2);
  });

  it('ignores measurements that do not cross the configured threshold', async () => {
    await service.evaluateMetric({
      id: 'metric-id',
      serverId: 'server-id',
      cpuUsage: 80,
      ramUsage: 40,
      timestamp: new Date(),
    });
    expect(prisma.incident.create).not.toHaveBeenCalled();
  });

  it('does not evaluate a rule when its metric is missing', async () => {
    prisma.alert.findMany.mockResolvedValue([
      {
        id: 'alert-id',
        metric: AlertMetric.RAM,
        threshold: 80,
        severity: AlertSeverity.Warning,
      },
    ]);

    await service.evaluateMetric({
      id: 'metric-id',
      serverId: 'server-id',
      cpuUsage: 40,
      ramUsage: null,
      timestamp: new Date(),
    });

    expect(prisma.incident.create).not.toHaveBeenCalled();
  });

  it('rejects alert thresholds outside the supported percentage range', async () => {
    const dto = Object.assign(new CreateAlertDto(), {
      serverId: 'e7a02999-6beb-41e1-9c2b-6e9a1fbd3a30',
      metric: AlertMetric.CPU,
      threshold: 101,
      severity: AlertSeverity.Warning,
    });
    const errors = await validate(dto);
    expect(errors.map((error) => error.property)).toContain('threshold');
  });
});
