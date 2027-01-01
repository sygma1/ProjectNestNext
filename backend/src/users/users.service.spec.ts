import { Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let prisma: {
    team: { findUnique: jest.Mock };
    user: {
      create: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      team: { findUnique: jest.fn() },
      user: {
        create: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    service = new UsersService(prisma as unknown as PrismaService);
  });

  it('hashes an administrator password before persisting the account', async () => {
    prisma.user.create.mockImplementation(({ data }) =>
      Promise.resolve({ id: 'user-1', ...data }),
    );

    const created = await service.create(
      'admin@example.com',
      'long-password',
      Role.Admin,
    );

    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        email: 'admin@example.com',
        role: Role.Admin,
      }),
    });
    const savedPassword = prisma.user.create.mock.calls[0][0].data.password;
    expect(savedPassword).not.toBe('long-password');
    await expect(bcrypt.compare('long-password', savedPassword)).resolves.toBe(
      true,
    );
    expect(created.password).toBe(savedPassword);
  });

  it('lists only public user fields and never selects passwords', async () => {
    prisma.user.findMany.mockResolvedValue([]);

    await service.findAll({});

    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: {},
      select: {
        id: true,
        email: true,
        role: true,
        displayName: true,
        teamId: true,
        team: { select: { name: true } },
      },
      skip: 0,
      take: 10,
      orderBy: { email: 'asc' },
    });
    expect(prisma.user.count).toHaveBeenCalledWith({ where: {} });
  });
});
