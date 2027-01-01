import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTeamDto } from './dto/create-team.dto';
import { QueryTeamDto } from './dto/query-team.dto';
import { UpdateTeamDto } from './dto/update-team.dto';

@Injectable()
export class TeamsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryTeamDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const where: Prisma.TeamWhereInput = query.search
      ? { name: { contains: query.search, mode: 'insensitive' } }
      : {};
    const [data, total] = await Promise.all([
      this.prisma.team.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' },
        include: { _count: { select: { users: true, projects: true } } },
      }),
      this.prisma.team.count({ where }),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: string) {
    const team = await this.prisma.team.findUnique({
      where: { id },
      include: { _count: { select: { users: true, projects: true } } },
    });
    if (!team) throw new NotFoundException(`Team ${id} not found`);
    return team;
  }

  async create(dto: CreateTeamDto) {
    const { userIds = [], ...team } = dto;
    if (userIds.length) {
      const users = await this.prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true },
      });
      const foundIds = new Set(users.map(user => user.id));
      const missingId = userIds.find(id => !foundIds.has(id));
      if (missingId) throw new NotFoundException(`User ${missingId} not found`);
    }
    return this.prisma.team.create({
      data: {
        ...team,
        users: userIds.length
          ? { connect: userIds.map(id => ({ id })) }
          : undefined,
      },
    });
  }

  async update(id: string, dto: UpdateTeamDto) {
    await this.findOne(id);
    return this.prisma.team.update({ where: { id }, data: dto });
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    try {
      await this.prisma.team.delete({ where: { id } });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'Team cannot be deleted while it has projects',
        );
      }
      throw error;
    }
  }
}
