import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { PeerReviewController } from './peer-review.controller';
import { UserRole } from '../users/entities/user.entity';

describe('PeerReviewController (Blind Peer Review & CRediT Matrix Persistence)', () => {
  let controller: PeerReviewController;
  let dataSource: any;
  const reviewer = { id: '11111111-1111-4111-8111-111111111111', email: 'ref@mit.edu' } as any;
  const author = { id: '22222222-2222-4222-8222-222222222222', email: 'author@mit.edu' } as any;
  const editor = {
    id: '33333333-3333-4333-8333-333333333333',
    email: 'editor@mit.edu',
    role: UserRole.RD_DIRECTOR,
    organizationId: 'org-mit',
  } as any;

  beforeEach(() => {
    dataSource = {
      query: vi.fn(async (_sql: string, params: any[]) => [
        {
          id: 'pr-1',
          manuscript_ref: params[0],
          verdict: params[2] || 'minor',
          matrix_json: { '0-0': 'lead' },
        },
      ]),
    };
    controller = new PeerReviewController(dataSource);
  });

  it('persists confidential double-blind evaluation for active assigned reviewer and transitions assignment to SUBMITTED', async () => {
    dataSource.query
      .mockResolvedValueOnce([{ id: 'assign-1', author_id: author.id, status: 'ASSIGNED' }])
      .mockResolvedValueOnce([{ id: 'pr-1', manuscript_ref: 'CAMBIUM-MS-9204', verdict: 'accept' }])
      .mockResolvedValueOnce([{ id: 'assign-1' }]);

    const res = await controller.submitEvaluation(
      { manuscriptRef: 'CAMBIUM-MS-9204', verdict: 'accept', originalityScore: 9.2 },
      reviewer,
    );
    expect(res.success).toBe(true);
    expect(dataSource.query).toHaveBeenCalledTimes(3);
    expect(res.data.verdict).toBe('accept');
    expect(dataSource.query.mock.calls[2][0]).toContain("SET status = 'SUBMITTED'");
  });

  it('blocks unassigned reviewer and author COI self-evaluation with 403', async () => {
    dataSource.query.mockResolvedValueOnce([]);
    await expect(
      controller.submitEvaluation({ manuscriptRef: 'CAMBIUM-MS-9204', verdict: 'accept' }, reviewer),
    ).rejects.toThrow(ForbiddenException);

    dataSource.query.mockResolvedValueOnce([{ id: 'assign-1', author_id: author.id, status: 'ASSIGNED' }]);
    await expect(
      controller.submitEvaluation({ manuscriptRef: 'CAMBIUM-MS-9204', verdict: 'accept' }, author),
    ).rejects.toThrow(ForbiddenException);
  });

  it('prevents assigning author as their own blind reviewer and supports editorial decision workflow', async () => {
    await expect(
      controller.assignReviewer(
        {
          manuscriptRef: 'CAMBIUM-MS-9204',
          title: 'Sample',
          reviewerId: author.id,
          authorId: author.id,
        },
        editor,
      ),
    ).rejects.toThrow(BadRequestException);

    // Requires SUBMITTED status for editorial decision
    dataSource.query.mockResolvedValueOnce([
      {
        id: 'assign-1',
        status: 'ASSIGNED',
        author_id: author.id,
        assigned_by: editor.id,
        organization_id: 'org-mit',
      },
    ]);
    await expect(
      controller.recordDecision(
        '44444444-4444-4444-8444-444444444444',
        { decision: 'accept' },
        editor,
      ),
    ).rejects.toThrow(ConflictException);

    // Records decision on SUBMITTED assignment
    dataSource.query
      .mockResolvedValueOnce([
        {
          id: 'assign-1',
          status: 'SUBMITTED',
          author_id: author.id,
          assigned_by: editor.id,
          organization_id: 'org-mit',
        },
      ])
      .mockResolvedValueOnce([{ id: 'assign-1', status: 'DECIDED', decision: 'minor' }]);
    const decisionRes = await controller.recordDecision(
      '44444444-4444-4444-8444-444444444444',
      { decision: 'minor', notes: 'Address reproducibility appendix.' },
      editor,
    );
    expect(decisionRes.success).toBe(true);
    expect(decisionRes.data.status).toBe('DECIDED');
  });

  it('sanitizes CRediT matrix keys/values before persistence', async () => {
    await controller.saveCreditMatrix(
      'CAMBIUM-MS-9204',
      {
        matrix: {
          '0-0': 'lead',
          '1-2': 'supporting',
          'bad<key>': 'lead',
        } as any,
      },
      reviewer,
    );
    const savedJson = JSON.parse(dataSource.query.mock.calls[0][1][3]);
    expect(savedJson).toEqual({ '0-0': 'lead', '1-2': 'supporting' });
  });

  it('rejects malformed manuscript references', async () => {
    await expect(
      controller.getMyEvaluation('../evil', reviewer),
    ).rejects.toThrow(BadRequestException);
  });
});
