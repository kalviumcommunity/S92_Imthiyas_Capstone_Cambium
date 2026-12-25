import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OpportunitiesService } from './opportunities.service';
import { NotFoundException } from '@nestjs/common';

describe('OpportunitiesService', () => {
  let oppService: OpportunitiesService;
  let mockOppRepo: any;
  let mockTagRepo: any;
  let mockDataSource: any;

  beforeEach(() => {
    mockOppRepo = {
      createQueryBuilder: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnThis(),
        addSelect: vi.fn().mockReturnThis(),
        getRawOne: vi.fn().mockResolvedValue({
          total: 10,
          grants: 4,
          cfps: 3,
          journals: 2,
          papers: 1,
        }),
        leftJoinAndSelect: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getManyAndCount: vi.fn().mockResolvedValue([[], 0]),
      }),
      findOne: vi.fn(),
      create: vi.fn(),
      save: vi.fn(),
      remove: vi.fn(),
    };

    mockTagRepo = {
      findOne: vi.fn(),
      create: vi.fn(),
      save: vi.fn(),
    };

    mockDataSource = {
      createQueryRunner: vi.fn(),
    };

    oppService = new OpportunitiesService(
      mockOppRepo as any,
      mockTagRepo as any,
      mockDataSource as any,
    );
  });

  it('should return aggregated opportunity stats', async () => {
    const res = await oppService.getOpportunityStats();
    expect(res.success).toBe(true);
    expect(res.stats.total).toBe(10);
    expect(res.stats.grants).toBe(4);
    expect(res.stats.cfps).toBe(3);
    expect(res.stats.journals).toBe(2);
    expect(res.stats.papers).toBe(1);
  });

  it('should throw NotFoundException if opportunity does not exist', async () => {
    mockOppRepo.findOne.mockResolvedValue(null);
    await expect(oppService.findOne('non-existent-id')).rejects.toThrow(NotFoundException);
  });

  it('should ignore malformed userEmbedding dimensions and fall back safely to tag/recent matching', async () => {
    const qbMock = {
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      setParameter: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([{ id: 'opp-fallback-1', title: 'NSF AI Grant' }]),
    };
    mockOppRepo.createQueryBuilder.mockReturnValue(qbMock);

    const res = await oppService.getRecommendations({
      userEmbedding: [0.1, 0.2, 0.3], // invalid dimension (!== 768)
      interests: ['Artificial Intelligence'],
      limit: 200, // exceeds cap of 50
    });

    expect(res.success).toBe(true);
    expect(res.count).toBe(1);
    expect(qbMock.addSelect).not.toHaveBeenCalled();
    expect(qbMock.take).toHaveBeenCalledWith(50);
  });

  it('should enforce pagination bounds on findAll and use cache when available', async () => {
    const qbMock = {
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getManyAndCount: vi.fn().mockResolvedValue([
        [
          {
            id: 'opp-1',
            createdBy: {
              id: 'u-1',
              fullName: 'Dr. Ada',
              institution: 'MIT',
              email: 'secret@mit.edu',
              orcidId: '0000-0001-2345-6789',
              organizationId: 'org-1',
              departmentId: 'dept-1',
              status: 'ACTIVE',
              tokenVersion: 3,
            },
          },
        ],
        1,
      ]),
    };
    mockOppRepo.createQueryBuilder.mockReturnValue(qbMock);

    const mockCache = {
      wrap: vi.fn((_key, fn) => fn()),
      invalidate: vi.fn().mockResolvedValue(undefined),
      invalidateByPrefix: vi.fn().mockResolvedValue(1),
    };
    const cachedService = new OpportunitiesService(
      mockOppRepo as any,
      mockTagRepo as any,
      mockDataSource as any,
      mockCache as any,
    );

    const res = await cachedService.findAll({ limit: 999, offset: 20 });
    expect(res.success).toBe(true);
    expect(qbMock.take).toHaveBeenCalledWith(100);
    expect(qbMock.skip).toHaveBeenCalledWith(20);
    expect(mockCache.wrap).toHaveBeenCalled();
    expect(qbMock.addSelect).toHaveBeenCalledWith([
      'creator.id',
      'creator.fullName',
      'creator.institution',
    ]);
    expect(res.data[0].createdBy).toEqual({
      id: 'u-1',
      fullName: 'Dr. Ada',
      institution: 'MIT',
    });

    // findOne also strips sensitive creator attributes
    mockOppRepo.findOne.mockResolvedValueOnce({
      id: 'opp-1',
      createdBy: {
        id: 'u-1',
        fullName: 'Dr. Ada',
        institution: 'MIT',
        email: 'secret@mit.edu',
        tokenVersion: 3,
      },
    });
    const detail = await cachedService.findOne('opp-1');
    expect(detail.data.createdBy).toEqual({
      id: 'u-1',
      fullName: 'Dr. Ada',
      institution: 'MIT',
    });
  });

  it('should batch-resolve tags without N+1 queries and invalidate caches on create', async () => {
    mockTagRepo.find = vi.fn().mockResolvedValue([{ id: 't-1', name: 'AI' }]);
    mockTagRepo.create.mockImplementation((d: any) => d);
    mockTagRepo.save.mockImplementation((d: any) => Promise.resolve({ id: 't-2', ...d }));
    mockOppRepo.create.mockImplementation((d: any) => d);
    mockOppRepo.save.mockImplementation((d: any) => Promise.resolve({ id: 'opp-new', ...d }));

    const mockCache = {
      wrap: vi.fn((_key, fn) => fn()),
      invalidate: vi.fn().mockResolvedValue(undefined),
      invalidateByPrefix: vi.fn().mockResolvedValue(1),
    };
    const cachedService = new OpportunitiesService(
      mockOppRepo as any,
      mockTagRepo as any,
      mockDataSource as any,
      mockCache as any,
    );

    await cachedService.create(
      {
        title: 'Quantum ML Grant',
        type: 'Grant' as any,
        organization: 'NSF',
        tags: ['AI', 'AI', 'Quantum'],
      },
      'user-1',
    );

    expect(mockTagRepo.find).toHaveBeenCalledTimes(1);
    expect(mockTagRepo.findOne).not.toHaveBeenCalled();
    expect(mockCache.invalidate).toHaveBeenCalledWith('opp:stats:global');
    expect(mockCache.invalidateByPrefix).toHaveBeenCalledWith('opp:list:');
    expect(mockCache.invalidateByPrefix).toHaveBeenCalledWith('opp:deadlines:');
  });
});
