import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { BookmarksService } from './bookmarks.service';

describe('BookmarksService (Day 12 Regression Suite)', () => {
  let service: BookmarksService;
  let mockRepo: any;

  beforeEach(() => {
    mockRepo = {
      find: vi.fn(),
      findOne: vi.fn(),
      create: vi.fn((d) => d),
      save: vi.fn((d) => Promise.resolve({ id: 'bm-1', ...d })),
      remove: vi.fn().mockResolvedValue(true),
    };
    service = new BookmarksService(mockRepo as any);
  });

  it('rejects duplicate bookmark creation before write', async () => {
    mockRepo.findOne.mockResolvedValueOnce({ id: 'bm-existing' });
    await expect(
      service.create({ user: 'user-1', opportunity: 'opp-1' }),
    ).rejects.toThrow(BadRequestException);
    expect(mockRepo.save).not.toHaveBeenCalled();
  });

  it('maps concurrent PostgreSQL 23505 unique conflict to BadRequestException', async () => {
    mockRepo.findOne.mockResolvedValueOnce(null);
    mockRepo.save.mockRejectedValueOnce({ code: '23505' });

    await expect(
      service.create({ user: 'user-1', opportunity: 'opp-1' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks IDOR attempts when deleting another scholar bookmark', async () => {
    mockRepo.findOne.mockResolvedValueOnce({
      id: 'bm-1',
      userId: 'victim-owner',
      opportunityId: 'opp-1',
    });

    await expect(service.remove('bm-1', 'attacker-id')).rejects.toThrow(
      ForbiddenException,
    );
    expect(mockRepo.remove).not.toHaveBeenCalled();
  });

  it('allows owner to delete bookmark and throws NotFoundException when absent', async () => {
    mockRepo.findOne.mockResolvedValueOnce({
      id: 'bm-1',
      userId: 'owner-1',
      opportunityId: 'opp-1',
    });

    const removed = await service.remove('bm-1', 'owner-1');
    expect(removed.success).toBe(true);
    expect(mockRepo.remove).toHaveBeenCalledTimes(1);

    mockRepo.findOne.mockResolvedValueOnce(null);
    await expect(service.remove('missing-id', 'owner-1')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('removeByOpportunity deletes by (userId, opportunityId) or throws NotFoundException', async () => {
    mockRepo.findOne.mockResolvedValueOnce({
      id: 'bm-1',
      userId: 'owner-1',
      opportunityId: 'opp-1',
    });
    const res = await service.removeByOpportunity('owner-1', 'opp-1');
    expect(res.success).toBe(true);
    expect(res.data).toEqual({ userId: 'owner-1', opportunityId: 'opp-1' });

    mockRepo.findOne.mockResolvedValueOnce(null);
    await expect(
      service.removeByOpportunity('owner-1', 'missing-opp'),
    ).rejects.toThrow(NotFoundException);
  });
});
