import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { SharingService } from './sharing.service';

describe('SharingService (Secure Sharing, Expiry & Revocation)', () => {
  let service: SharingService;
  let dataSource: any;
  let notifications: any;
  const owner = { id: 'owner-1', email: 'owner@mit.edu', organizationId: 'org-1', role: 'Researcher' } as any;
  const other = { id: 'other-2', email: 'other@mit.edu', organizationId: 'org-2', role: 'Researcher' } as any;

  beforeEach(() => {
    dataSource = { query: vi.fn().mockResolvedValue([]) };
    notifications = { create: vi.fn().mockResolvedValue({ success: true }) };
    service = new SharingService(dataSource, notifications);
  });

  it('requires recipientUserId for USER scope and sends notification when provided', async () => {
    await expect(
      service.createShare(owner, { resourceType: 'workspace_document', resourceId: 'doc-1', scope: 'USER' }),
    ).rejects.toThrow(BadRequestException);

    dataSource.query
      .mockResolvedValueOnce([{ '?column?': 1 }]) // ownership verified
      .mockResolvedValueOnce([{ id: 'share-1', scope: 'USER', permission: 'READ' }]);
    const res = await service.createShare(owner, {
      resourceType: 'workspace_document',
      resourceId: 'doc-1',
      scope: 'USER',
      recipientUserId: 'recipient-9',
    });
    expect(res.success).toBe(true);
    expect(notifications.create).toHaveBeenCalledTimes(1);

    // IDOR: non-owner cannot share another user's private document
    dataSource.query.mockResolvedValueOnce([]);
    await expect(
      service.createShare(other, {
        resourceType: 'workspace_document',
        resourceId: 'doc-owned-by-owner-1',
        scope: 'LINK',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('creates expiring LINK share storing only SHA-256 token_hash and rejects revoked links', async () => {
    dataSource.query
      .mockResolvedValueOnce([{ '?column?': 1 }]) // ownership verified
      .mockResolvedValueOnce([{ id: 'share-link-1', scope: 'LINK' }]);
    const created = await service.createShare(owner, {
      resourceType: 'upload_artifact',
      resourceId: 'art-1',
      scope: 'LINK',
      expiresInHours: 24,
    });
    expect(created.shareToken).toBeTruthy();
    const storedHash = dataSource.query.mock.calls[1][1][8];
    expect(storedHash).toBe(createHash('sha256').update(created.shareToken!).digest('hex'));

    // Revoked link must return NotFoundException
    dataSource.query.mockResolvedValueOnce([
      { id: 'share-link-1', token_hash: storedHash, revoked_at: new Date().toISOString() },
    ]);
    await expect(service.resolveShareLink(created.shareToken!)).rejects.toThrow(NotFoundException);

    // Expired link must return NotFoundException
    dataSource.query.mockResolvedValueOnce([
      { id: 'share-link-1', token_hash: storedHash, revoked_at: null, expires_at: new Date(Date.now() - 1000).toISOString() },
    ]);
    await expect(service.resolveShareLink(created.shareToken!)).rejects.toThrow(NotFoundException);
  });

  it('prevents non-owners from revoking shares', async () => {
    dataSource.query.mockResolvedValueOnce([{ id: 's-1', owner_id: 'owner-1', revoked_at: null }]);
    await expect(service.revokeShare('s-1', other)).rejects.toThrow(ForbiddenException);

    dataSource.query.mockResolvedValueOnce([{ id: 's-1', owner_id: 'owner-1', revoked_at: null }]);
    dataSource.query.mockResolvedValueOnce([]);
    const ok = await service.revokeShare('s-1', owner);
    expect(ok.success).toBe(true);
  });
});
