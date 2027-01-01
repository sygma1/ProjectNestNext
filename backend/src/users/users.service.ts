import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { QueryUserDto } from './dto/query-user.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateUserDto } from './dto/update-user.dto';

export type PublicUser = Pick<
  User,
  'id' | 'email' | 'role' | 'displayName' | 'teamId'
> & { team?: { name: string } | null };

const publicUserSelect = {
  id: true,
  email: true,
  role: true,
  displayName: true,
  teamId: true,
  team: { select: { name: true } },
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async create(
    email: string,
    password: string,
    role: Role = Role.Viewer,
    teamId?: string | null,
    displayName?: string,
  ): Promise<User> {
    if (
      teamId &&
      !(await this.prisma.team.findUnique({ where: { id: teamId } }))
    ) {
      throw new NotFoundException(`Team ${teamId} not found`);
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    try {
      return await this.prisma.user.create({
        data: { email, password: hashedPassword, role, teamId, displayName },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  createManaged(dto: CreateUserDto): Promise<PublicUser> {
    return this.create(
      dto.email,
      dto.password,
      dto.role,
      dto.teamId,
      dto.displayName,
    ).then(({ id, email, role, displayName, teamId }) => ({
      id,
      email,
      role,
      displayName,
      teamId,
    }));
  }

  async findAll(query: QueryUserDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const where: Prisma.UserWhereInput = {};
    if (query.role) where.role = query.role;
    if (query.teamId) where.teamId = query.teamId;
    if (query.search) {
      where.OR = [
        { email: { contains: query.search, mode: 'insensitive' } },
        { displayName: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: publicUserSelect,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { email: 'asc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: publicUserSelect,
    });
    if (!user) throw new NotFoundException(`User ${id} not found`);
    return user;
  }

  async updateProfile(id: string, dto: UpdateProfileDto): Promise<PublicUser> {
    await this.findById(id);
    return this.prisma.user.update({
      where: { id },
      data: dto,
      select: publicUserSelect,
    });
  }

  async updateManaged(id: string, dto: UpdateUserDto): Promise<PublicUser> {
    await this.findById(id);
    if (
      dto.teamId &&
      !(await this.prisma.team.findUnique({ where: { id: dto.teamId } }))
    ) {
      throw new NotFoundException(`Team ${dto.teamId} not found`);
    }
    return this.prisma.user.update({
      where: { id },
      data: dto,
      select: publicUserSelect,
    });
  }

  async remove(id: string): Promise<void> {
    await this.findById(id);
    await this.prisma.user.delete({ where: { id } });
  }
}
