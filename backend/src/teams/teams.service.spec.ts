import { PrismaService } from '../prisma/prisma.service';
import { QueryTeamDto } from './dto/query-team.dto';
import { TeamsService } from './teams.service';

describe('TeamsService', () => {
  let service: TeamsService;
  let prisma: {
    team: {
      findMany: jest.Mock;
      count: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      team: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    service = new TeamsService(prisma as unknown as PrismaService);
  });

  it('paginates and searches teams while returning relationship counts', async () => {
    const teams = [
      { id: 'team-1', name: 'Platform', _count: { users: 2, projects: 3 } },
    ];
    prisma.team.findMany.mockResolvedValue(teams);
    prisma.team.count.mockResolvedValue(7);

    const result = await service.findAll({
      page: 2,
      limit: 3,
      search: 'plat',
    } satisfies QueryTeamDto);

    expect(prisma.team.findMany).toHaveBeenCalledWith({
      where: { name: { contains: 'plat', mode: 'insensitive' } },
      skip: 3,
      take: 3,
      orderBy: { name: 'asc' },
      include: { _count: { select: { users: true, projects: true } } },
    });
    expect(result).toEqual({
      data: teams,
      meta: { page: 2, limit: 3, total: 7, totalPages: 3 },
    });
  });
});
