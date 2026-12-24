import {
  Injectable,
  Inject,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import type { AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { NotificationsService } from '../notifications/notifications.service';

export type ShareResourceType =
  | 'workspace_document'
  | 'upload_artifact'
  | 'project'
  | 'research_opportunity';

export type ShareScope = 'PRIVATE' | 'USER' | 'WORKSPACE' | 'INSTITUTION' | 'LINK';
export type SharePermission = 'READ' | 'COMMENT' | 'EDIT';

export interface CreateShareInput {
  resourceType: ShareResourceType;
  resourceId: string;
  scope: ShareScope;
  permission?: SharePermission;
  recipientUserId?: string;
  workspaceId?: string;
  expiresInHours?: number;
}

@Injectable()
export class SharingService {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  private hashToken(raw: string): string {
    return createHash('sha256').update(raw.trim()).digest('hex');
  }

  async createShare(owner: AuthenticatedUser, input: CreateShareInput) {
    if (!input.resourceId?.trim()) {
      throw new BadRequestException('resourceId is required.');
    }
    if (input.scope === 'USER' && !input.recipientUserId) {
      throw new BadRequestException('recipientUserId is required for USER scope shares.');
    }

    // Ownership verification: prevent IDOR sharing of another user's private resources
    if (owner.role !== 'SuperAdmin' && input.resourceType !== 'research_opportunity') {
      let ownRows: any[] = [];
      if (input.resourceType === 'project') {
        ownRows = await this.dataSource.query(
          `SELECT 1 FROM public.group_projects WHERE id::text = $1 AND owner_id = $2 LIMIT 1`,
          [input.resourceId.trim(), owner.id],
        );
      } else if (input.resourceType === 'workspace_document') {
        ownRows = await this.dataSource.query(
          `SELECT 1
           FROM public.workspace_documents wd
           INNER JOIN public.group_projects gp ON gp.id = wd.project_id
           WHERE wd.id::text = $1 AND gp.owner_id = $2
           LIMIT 1`,
          [input.resourceId.trim(), owner.id],
        );
      } else if (input.resourceType === 'upload_artifact') {
        ownRows = await this.dataSource.query(
          `SELECT 1 FROM public.upload_artifacts WHERE id::text = $1 AND owner_id = $2 LIMIT 1`,
          [input.resourceId.trim(), owner.id],
        );
      }
      if (!Array.isArray(ownRows) || ownRows.length === 0) {
        throw new ForbiddenException(
          `Access denied: you do not own this ${input.resourceType.replace('_', ' ')}.`,
        );
      }
    }

    const permission: SharePermission = input.permission || 'READ';
    const rawLinkToken = input.scope === 'LINK' ? randomBytes(24).toString('base64url') : null;
    const tokenHash = rawLinkToken ? this.hashToken(rawLinkToken) : null;
    const boundedHours =
      typeof input.expiresInHours === 'number' && Number.isFinite(input.expiresInHours)
        ? Math.min(Math.max(Math.round(input.expiresInHours), 1), 24 * 90)
        : input.scope === 'LINK'
          ? 24 * 7
          : null;
    const expiresAt = boundedHours ? new Date(Date.now() + boundedHours * 3600 * 1000) : null;

    const rows = await this.dataSource.query(
      `INSERT INTO public.resource_shares (
         resource_type, resource_id, owner_id, scope,
         recipient_user_id, workspace_id, organization_id,
         permission, token_hash, expires_at, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
       RETURNING id, resource_type, resource_id, scope, recipient_user_id,
                 workspace_id, permission, expires_at, revoked_at, created_at`,
      [
        input.resourceType,
        input.resourceId.trim(),
        owner.id,
        input.scope,
        input.recipientUserId || null,
        input.workspaceId || null,
        input.scope === 'INSTITUTION' ? owner.organizationId || null : null,
        permission,
        tokenHash,
        expiresAt,
      ],
    );

    if (input.scope === 'USER' && input.recipientUserId && this.notificationsService) {
      await this.notificationsService
        .create({
          user: input.recipientUserId,
          type: 'SHARE',
          title: 'Resource Shared With You',
          message: `A ${input.resourceType.replace('_', ' ')} was shared with ${permission} access.`,
          link:
            input.resourceType === 'project'
              ? `/workspace?projectId=${input.resourceId}`
              : `/opportunities`,
          dedupKey: `share:${rows[0]?.id}:${input.recipientUserId}`,
        } as any)
        .catch(() => {});
    }

    return {
      success: true,
      data: rows[0],
      ...(rawLinkToken ? { shareToken: rawLinkToken } : {}),
    };
  }

  async listOwnedShares(ownerId: string) {
    const rows = await this.dataSource.query(
      `SELECT id, resource_type, resource_id, scope, recipient_user_id,
              workspace_id, permission, expires_at, revoked_at, created_at
       FROM public.resource_shares
       WHERE owner_id = $1
       ORDER BY created_at DESC
       LIMIT 100`,
      [ownerId],
    );
    return { success: true, count: rows.length, data: rows };
  }

  async listSharedWithMe(user: AuthenticatedUser) {
    const rows = await this.dataSource.query(
      `SELECT id, resource_type, resource_id, owner_id, scope,
              workspace_id, permission, expires_at, created_at
       FROM public.resource_shares
       WHERE revoked_at IS NULL
         AND (expires_at IS NULL OR expires_at > NOW())
         AND (
           recipient_user_id = $1
           OR (scope = 'INSTITUTION' AND organization_id IS NOT NULL AND organization_id = $2)
         )
       ORDER BY created_at DESC
       LIMIT 100`,
      [user.id, user.organizationId || null],
    );
    return { success: true, count: rows.length, data: rows };
  }

  async resolveShareLink(rawToken: string) {
    if (!rawToken || rawToken.trim().length < 16) {
      throw new NotFoundException('Share link is invalid or expired.');
    }
    const candidateHash = this.hashToken(rawToken);
    const rows = await this.dataSource.query(
      `SELECT id, resource_type, resource_id, owner_id, permission,
              token_hash, expires_at, revoked_at, created_at
       FROM public.resource_shares
       WHERE token_hash = $1 AND scope = 'LINK'
       LIMIT 1`,
      [candidateHash],
    );
    const share = rows?.[0];
    if (!share || share.revoked_at) {
      throw new NotFoundException('Share link has been revoked or does not exist.');
    }
    if (share.expires_at && new Date(share.expires_at).getTime() <= Date.now()) {
      throw new NotFoundException('Share link has expired.');
    }
    const expected = Buffer.from(String(share.token_hash), 'utf8');
    const actual = Buffer.from(candidateHash, 'utf8');
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw new NotFoundException('Share link is invalid or expired.');
    }
    return {
      success: true,
      data: {
        id: share.id,
        resourceType: share.resource_type,
        resourceId: share.resource_id,
        permission: share.permission,
        expiresAt: share.expires_at,
      },
    };
  }

  async revokeShare(shareId: string, caller: AuthenticatedUser) {
    const existing = await this.dataSource.query(
      `SELECT id, owner_id, revoked_at FROM public.resource_shares WHERE id = $1 LIMIT 1`,
      [shareId],
    );
    if (!existing?.[0]) {
      throw new NotFoundException('Share record not found.');
    }
    if (existing[0].owner_id !== caller.id && caller.role !== 'SuperAdmin') {
      throw new ForbiddenException('Only the resource owner may revoke this share.');
    }
    await this.dataSource.query(
      `UPDATE public.resource_shares SET revoked_at = COALESCE(revoked_at, NOW()) WHERE id = $1`,
      [shareId],
    );
    return { success: true, revokedShareId: shareId };
  }

  async canAccessResource(
    user: AuthenticatedUser,
    resourceType: ShareResourceType,
    resourceId: string,
  ): Promise<boolean> {
    const rows = await this.dataSource.query(
      `SELECT 1 FROM public.resource_shares
       WHERE resource_type = $1
         AND resource_id = $2
         AND revoked_at IS NULL
         AND (expires_at IS NULL OR expires_at > NOW())
         AND (
           owner_id = $3
           OR recipient_user_id = $3
           OR (scope = 'INSTITUTION' AND organization_id IS NOT NULL AND organization_id = $4)
         )
       LIMIT 1`,
      [resourceType, resourceId, user.id, user.organizationId || null],
    );
    return Array.isArray(rows) && rows.length > 0;
  }
}
