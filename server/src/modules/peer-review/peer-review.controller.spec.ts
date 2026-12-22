import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { PeerReviewController } from './peer-review.controller';

describe('PeerReviewController (Blind Peer Review & CRediT Matrix Persistence)', () => {
  let controller: PeerReviewController;
  let dataSource: any;
  const reviewer = { id: '11111111-1111-4111-8111-111111111111', email: 'ref@mit.edu' } as any;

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

  it('persists confidential double-blind evaluation', async () => {
    const res = await controller.submitEvaluation(
      { manuscriptRef: 'CAMBIUM-MS-9204', verdict: 'accept', originalityScore: 9.2 },
      reviewer,
    );
    expect(res.success).toBe(true);
    expect(dataSource.query).toHaveBeenCalledTimes(1);
    expect(res.data.verdict).toBe('accept');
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
    const savedJson = JSON.parse(dataSource.query.mock.calls[0][1][2]);
    expect(savedJson).toEqual({ '0-0': 'lead', '1-2': 'supporting' });
  });

  it('rejects malformed manuscript references', async () => {
    await expect(
      controller.getMyEvaluation('../evil', reviewer),
    ).rejects.toThrow(BadRequestException);
  });
});
