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

  it('CAN-02: checks uploader_id on upload_artifact, created_by_id on research_opportunity, and enforces WORKSPACE/INSTITUTION validation', async () => {
    dataSource.query
      .mockResolvedValueOnce([{ '?column?': 1 }])
      .mockResolvedValueOnce([{ id: 'share-art', scope: 'USER' }]);
    await service.createShare(owner, {
      resourceType: 'upload_artifact',
      resourceId: 'art-9',
      scope: 'USER',
      recipientUserId: 'recipient-2',
    });
    const artOwnerSql: string = dataSource.query.mock.calls[0][0];
    expect(artOwnerSql).toContain('uploader_id = $2');
    expect(artOwnerSql).not.toContain('owner_id = $2');

    // research_opportunity ownership enforced via created_by_id
    dataSource.query.mockResolvedValueOnce([]);
    await expect(
      service.createShare(other, {
        resourceType: 'research_opportunity',
        resourceId: 'opp-9',
        scope: 'USER',
        recipientUserId: 'recipient-2',
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(dataSource.query.mock.calls[2][0]).toContain('created_by_id = $2');

    // WORKSPACE scope requires workspaceId
    await expect(
      service.createShare(owner, {
        resourceType: 'project',
        resourceId: 'proj-1',
        scope: 'WORKSPACE',
      }),
    ).rejects.toThrow(BadRequestException);

    // INSTITUTION scope requires caller organizationId
    await expect(
      service.createShare(
        { id: 'u-no-org', role: 'Researcher' } as any,
        { resourceType: 'project', resourceId: 'proj-1', scope: 'INSTITUTION' },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('CAN-02: includes WORKSPACE scope in listSharedWithMe and canAccessResource, and cascades revocation', async () => {
    dataSource.query.mockResolvedValueOnce([{ id: 's-ws-1', scope: 'WORKSPACE' }]);
    const listRes = await service.listSharedWithMe(owner);
    expect(listRes.count).toBe(1);
    const listSql: string = dataSource.query.mock.calls[0][0];
    expect(listSql).toContain("rs.scope = 'WORKSPACE'");
    expect(listSql).toContain("pm_ws.revoked_at IS NULL");

    dataSource.query.mockResolvedValueOnce([{ '?column?': 1 }]);
    expect(await service.canAccessResource(other, 'upload_artifact', 'art-1')).toBe(true);
    const canAccessSql: string = dataSource.query.mock.calls[1][0];
    expect(canAccessSql).toContain("rs.scope = 'WORKSPACE'");
    expect(canAccessSql).toContain('rs.revoked_at IS NULL');

    // After revocation query returns empty
    dataSource.query.mockResolvedValueOnce([]);
    expect(await service.canAccessResource(other, 'upload_artifact', 'art-1')).toBe(false);

    // Cascade revocation for removed workspace member
    dataSource.query.mockResolvedValueOnce([{ id: 'revoked-1' }]);
    const revokedCount = await service.revokeWorkspaceUserShares('ws-1', 'user-removed');
    expect(revokedCount).toBe(1);
    expect(dataSource.query.mock.calls[3][0]).toContain('UPDATE public.resource_shares');
  });
});
