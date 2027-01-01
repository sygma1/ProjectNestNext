import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AlertMetric, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { getQueryRange } from '../monitoring/query-range';
import { CreateAlertDto } from './dto/create-alert.dto';
import { QueryAlertsDto } from './dto/query-alerts.dto';
import { QueryIncidentsDto } from './dto/query-incidents.dto';
import { UpdateAlertDto } from './dto/update-alert.dto';

@Injectable()
export class AlertsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryAlertsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const where: Prisma.AlertWhereInput = {};
    if (query.serverId) where.serverId = query.serverId;
    if (query.metric) where.metric = query.metric;
    if (query.severity) where.severity = query.severity;
    if (query.enabled !== undefined) where.enabled = query.enabled;
    const [data, total] = await Promise.all([
      this.prisma.alert.findMany({
        where,
        include: { server: true },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { id: 'asc' },
      }),
      this.prisma.alert.count({ where }),
    ]);
    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async create(dto: CreateAlertDto) {
    const server = await this.prisma.server.findUnique({
      where: { id: dto.serverId },
      select: { id: true },
    });
    if (!server)
      throw new NotFoundException(`Server ${dto.serverId} not found`);
    return this.prisma.alert.create({ data: dto });
  }

  async update(id: string, dto: UpdateAlertDto) {
    await this.requireAlert(id);
    if (dto.serverId) {
      const server = await this.prisma.server.findUnique({
        where: { id: dto.serverId },
        select: { id: true },
      });
      if (!server)
        throw new NotFoundException(`Server ${dto.serverId} not found`);
    }
    return this.prisma.alert.update({ where: { id }, data: dto });
  }

  async remove(id: string): Promise<void> {
    await this.requireAlert(id);
    const incidents = await this.prisma.incident.count({
      where: { alertId: id },
    });
    if (incidents > 0) {
      throw new ConflictException(
        'Alert rules with incident history cannot be deleted; disable the rule instead',
      );
    }
    await this.prisma.alert.delete({ where: { id } });
  }

  async findIncidents(query: QueryIncidentsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const triggeredAt = getQueryRange(query.from, query.to);
    const where: Prisma.IncidentWhereInput = { triggeredAt };
    if (query.open !== undefined) {
      where.resolvedAt = query.open ? null : { not: null };
    }
    if (query.serverId) where.alert = { serverId: query.serverId };
    if (query.severity) where.severity = query.severity;
    const [data, total] = await Promise.all([
      this.prisma.incident.findMany({
        where,
        include: { alert: { include: { server: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { triggeredAt: 'desc' },
      }),
      this.prisma.incident.count({ where }),
    ]);
    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async resolveIncident(id: string) {
    const incident = await this.prisma.incident.findUnique({ where: { id } });
    if (!incident) throw new NotFoundException(`Incident ${id} not found`);
    if (incident.resolvedAt) {
      throw new ConflictException(`Incident ${id} is already resolved`);
    }
    return this.prisma.incident.update({
      where: { id },
      data: { resolvedAt: new Date(), activeKey: null },
    });
  }

  async evaluateMetric(metric: {
    id: string;
    serverId: string;
    cpuUsage: number | null;
    ramUsage: number | null;
    timestamp: Date;
  }): Promise<void> {
    const rules = await this.prisma.alert.findMany({
      where: { serverId: metric.serverId, enabled: true },
    });
    for (const rule of rules) {
      const value =
        rule.metric === AlertMetric.CPU ? metric.cpuUsage : metric.ramUsage;
      if (value === null || value <= rule.threshold) continue;
      try {
        await this.prisma.incident.create({
          data: {
            alertId: rule.id,
            activeKey: rule.id,
            severity: rule.severity,
            message: `${rule.metric} usage ${value.toFixed(2)}% exceeded threshold ${rule.threshold}%`,
            triggeredAt: metric.timestamp,
          },
        });
      } catch (error) {
        const target =
          error instanceof Prisma.PrismaClientKnownRequestError
            ? error.meta?.target
            : undefined;
        const duplicateActiveIncident =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002' &&
          (target === 'Incident_activeKey_key' ||
            (Array.isArray(target) && target.includes('activeKey')));
        if (duplicateActiveIncident) {
          continue;
        }
        throw error;
      }
    }
  }

  async summarize(query: QueryIncidentsDto) {
    const triggeredAt = getQueryRange(query.from, query.to);
    const where: Prisma.IncidentWhereInput = { triggeredAt };
    if (query.serverId) where.alert = { serverId: query.serverId };
    if (query.severity) where.severity = query.severity;
    const [total, open, bySeverity] = await Promise.all([
      this.prisma.incident.count({ where }),
      this.prisma.incident.count({ where: { ...where, resolvedAt: null } }),
      this.prisma.incident.groupBy({
        by: ['severity'],
        where,
        _count: { _all: true },
      }),
    ]);
    const counts = { Info: 0, Warning: 0, Critical: 0 };
    for (const item of bySeverity) counts[item.severity] = item._count._all;
    return { total, open, resolved: total - open, bySeverity: counts };
  }

  private async requireAlert(id: string) {
    const alert = await this.prisma.alert.findUnique({ where: { id } });
    if (!alert) throw new NotFoundException(`Alert ${id} not found`);
    return alert;
  }
}
