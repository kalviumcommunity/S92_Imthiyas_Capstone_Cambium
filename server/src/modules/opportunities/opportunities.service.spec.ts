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
});
