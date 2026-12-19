import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CommunityService } from './community.service';
import { CommunityController } from './community.controller';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../users/entities/user.entity';

describe('Wave 5 — Community Moderation & Trust Signals', () => {
  let service: CommunityService;
  let mockPostRepo: any;
  let mockCommentRepo: any;
  let mockReactionRepo: any;
  let mockUserRepo: any;
  let mockReportRepo: any;
  let qbMock: any;

  beforeEach(() => {
    qbMock = {
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([
        {
          id: 'post-1',
          title: 'Verified Institutional Study',
          moderationStatus: 'ACTIVE',
          author: {
            id: 'user-1',
            institution: 'MIT (self-claimed)',
            organizationId: 'org-mit-1',
            orcidId: '0000-0002-1825-0097',
          },
        },
        {
          id: 'post-2',
          title: 'Independent Researcher Note',
          moderationStatus: 'ACTIVE',
          author: {
            id: 'user-2',
            institution: 'Independent Lab',
            organizationId: null,
          },
        },
      ]),
    };

    mockPostRepo = {
      createQueryBuilder: vi.fn(() => qbMock),
      findOne: vi.fn().mockResolvedValue({
        id: 'post-1',
        title: 'Verified Institutional Study',
        moderationStatus: 'ACTIVE',
        author: {
          id: 'user-1',
          institution: 'MIT (self-claimed)',
          organizationId: 'org-mit-1',
        },
      }),
      save: vi.fn((data) => Promise.resolve(data)),
    };

    mockCommentRepo = {};
    mockReactionRepo = {};
    mockUserRepo = {};
    mockReportRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((data) => ({ id: 'report-1', ...data })),
      save: vi.fn((data) => Promise.resolve(data)),
      count: vi.fn().mockResolvedValue(1),
      find: vi.fn().mockResolvedValue([]),
    };

    service = new CommunityService(
      mockPostRepo,
      mockCommentRepo,
      mockReactionRepo,
      mockUserRepo,
      mockReportRepo,
    );
  });

  it('separates verified ORCID/institutional trust signals from self-claimed institution', async () => {
    const feed = await service.getFeed({});

    expect(qbMock.andWhere).toHaveBeenCalledWith(
      'post.moderationStatus != :hiddenStatus',
      { hiddenStatus: 'HIDDEN' },
    );
    expect(feed.data[0].trustSignals).toEqual({
      orcidVerified: true,
      institutionalVerified: true,
      selfClaimedInstitution: 'MIT (self-claimed)',
    });
    expect(feed.data[1].trustSignals).toEqual({
      orcidVerified: false,
      institutionalVerified: false,
      selfClaimedInstitution: 'Independent Lab',
    });
  });

  it('excludes HIDDEN posts from getPostById', async () => {
    mockPostRepo.findOne.mockResolvedValueOnce({
      id: 'post-hidden',
      moderationStatus: 'HIDDEN',
    });

    await expect(service.getPostById('post-hidden')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('creates a report and auto-quarantines post to UNDER_REVIEW at 3 open reports', async () => {
    mockReportRepo.count.mockResolvedValueOnce(3);

    const res = await service.createReport('post-1', 'reporter-1', {
      reason: 'FABRICATED_CITATION',
      details: 'DOI does not resolve',
    });

    expect(res.success).toBe(true);
    expect(res.postModerationStatus).toBe('UNDER_REVIEW');
    expect(mockPostRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'post-1', moderationStatus: 'UNDER_REVIEW' }),
    );
  });

  it('rejects duplicate open report from the same reporter', async () => {
    mockReportRepo.findOne.mockResolvedValueOnce({
      id: 'existing-report',
      status: 'OPEN',
    });

    await expect(
      service.createReport('post-1', 'reporter-1', { reason: 'SPAM' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('resolves report by quarantining (HIDDEN) and restoring (ACTIVE) post', async () => {
    const post = { id: 'post-1', moderationStatus: 'UNDER_REVIEW' };
    const report = { id: 'report-1', postId: 'post-1', status: 'OPEN', post };
    mockReportRepo.findOne.mockResolvedValue(report);

    const quarantined = await service.resolveReport('report-1', 'mod-1', {
      decision: 'QUARANTINE',
      resolutionNote: 'Confirmed fabricated citation',
    });
    expect(quarantined.postModerationStatus).toBe('HIDDEN');
    expect(quarantined.data.status).toBe('QUARANTINED');

    const restored = await service.resolveReport('report-1', 'mod-1', {
      decision: 'RESTORE',
      resolutionNote: 'Author provided valid DOI erratum',
    });
    expect(restored.postModerationStatus).toBe('ACTIVE');
    expect(restored.data.status).toBe('RESTORED');
  });

  it('enforces moderator roles via RolesGuard on report resolution endpoints', () => {
    const guard = new RolesGuard(new Reflector());
    const contextFor = (role: UserRole) =>
      ({
        getHandler: () => CommunityController.prototype.resolveReport,
        getClass: () => CommunityController,
        switchToHttp: () => ({
          getRequest: () => ({ user: { id: 'u1', role } }),
        }),
      }) as any;

    expect(() => guard.canActivate(contextFor(UserRole.RESEARCHER))).toThrow(
      ForbiddenException,
    );
    expect(guard.canActivate(contextFor(UserRole.COMPLIANCE_OFFICER))).toBe(true);
    expect(guard.canActivate(contextFor(UserRole.SUPER_ADMIN))).toBe(true);
  });
});
