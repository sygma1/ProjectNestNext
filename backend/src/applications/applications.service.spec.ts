import { ApplicationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ApplicationsService } from './applications.service';

describe('ApplicationsService', () => {
  let service: ApplicationsService;
  let prisma: {
    application: {
      findMany: jest.Mock;
      count: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      application: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    service = new ApplicationsService(prisma as unknown as PrismaService);
  });

  it('applies application filters, search and pagination', async () => {
    const data = [{ id: 'application-1', name: 'Payments API' }];
    prisma.application.findMany.mockResolvedValue(data);
    prisma.application.count.mockResolvedValue(1);

    const result = await service.findAll({
      page: 1,
      limit: 5,
      search: 'payments',
      environment: 'production',
      status: ApplicationStatus.Active,
      serverId: 'e7a02999-6beb-41e1-9c2b-6e9a1fbd3a30',
    });

    expect(prisma.application.findMany).toHaveBeenCalledWith({
      where: {
        environment: 'production',
        status: ApplicationStatus.Active,
        serverId: 'e7a02999-6beb-41e1-9c2b-6e9a1fbd3a30',
        OR: [
          { name: { contains: 'payments', mode: 'insensitive' } },
          { version: { contains: 'payments', mode: 'insensitive' } },
          { environment: { contains: 'payments', mode: 'insensitive' } },
        ],
      },
      skip: 0,
      take: 5,
      orderBy: { name: 'asc' },
      include: { server: true },
    });
    expect(result).toEqual({
      data,
      meta: { page: 1, limit: 5, total: 1, totalPages: 1 },
    });
  });
});
