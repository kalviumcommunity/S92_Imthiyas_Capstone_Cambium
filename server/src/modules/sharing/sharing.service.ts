import {
  Injectable,
  Inject,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import type { AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { NotificationsService } from '../notifications/notifications.service';
import { activeMembershipSql } from '../../common/authz/active-membership.util';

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
    if (input.scope === 'WORKSPACE' && !input.workspaceId?.trim()) {
      throw new BadRequestException('workspaceId is required for WORKSPACE scope shares.');
    }
    if (input.scope === 'INSTITUTION' && !owner.organizationId) {
      throw new BadRequestException(
        'Caller must belong to an organization to create INSTITUTION scope shares.',
      );
    }

    const normalizedWorkspaceId = input.workspaceId?.trim() || null;

    // Validate caller owns or is an active member of the target workspace for WORKSPACE scope
    if (input.scope === 'WORKSPACE' && normalizedWorkspaceId && owner.role !== 'SuperAdmin') {
      const wsRows = await this.dataSource.query(
        `SELECT 1
         FROM public.group_projects gp
         LEFT JOIN public.project_members pm
           ON pm.project_id = gp.id
           AND pm.user_id = $2
           AND ${activeMembershipSql('pm')}
         WHERE gp.id::text = $1
           AND (gp.owner_id = $2 OR pm.user_id IS NOT NULL)
         LIMIT 1`,
        [normalizedWorkspaceId, owner.id],
      );
      if (!Array.isArray(wsRows) || wsRows.length === 0) {
        throw new ForbiddenException(
          'Access denied: you must own or be an active member of the target workspace.',
        );
      }
    }

    // Ownership verification: prevent IDOR sharing of another user's private resources
    if (owner.role !== 'SuperAdmin') {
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
          `SELECT 1 FROM public.upload_artifacts WHERE id::text = $1 AND uploader_id = $2 LIMIT 1`,
          [input.resourceId.trim(), owner.id],
        );
      } else if (input.resourceType === 'research_opportunity') {
        ownRows = await this.dataSource.query(
          `SELECT 1 FROM public.research_opportunities WHERE id::text = $1 AND created_by_id = $2 LIMIT 1`,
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
        normalizedWorkspaceId,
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
       FROM public.resource_shares rs
       WHERE rs.revoked_at IS NULL
         AND (rs.expires_at IS NULL OR rs.expires_at > NOW())
         AND (
           rs.recipient_user_id = $1
           OR (rs.scope = 'INSTITUTION' AND rs.organization_id IS NOT NULL AND rs.organization_id = $2)
           OR (
             rs.scope = 'WORKSPACE'
             AND rs.workspace_id IS NOT NULL
             AND (
               EXISTS (
                 SELECT 1 FROM public.group_projects gp_ws
                 WHERE gp_ws.id = rs.workspace_id AND gp_ws.owner_id = $1
               )
               OR EXISTS (
                 SELECT 1 FROM public.project_members pm_ws
                 WHERE pm_ws.project_id = rs.workspace_id
                   AND pm_ws.user_id = $1
                   AND ${activeMembershipSql('pm_ws')}
               )
             )
           )
         )
       ORDER BY rs.created_at DESC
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
    if (!user?.id || !resourceId) return false;
    if (user.role === 'SuperAdmin') return true;
    const rows = await this.dataSource.query(
      `SELECT 1 FROM public.resource_shares rs
       WHERE rs.resource_type = $1
         AND rs.resource_id = $2
         AND rs.revoked_at IS NULL
         AND (rs.expires_at IS NULL OR rs.expires_at > NOW())
         AND (
           rs.owner_id = $3
           OR rs.recipient_user_id = $3
           OR (rs.scope = 'INSTITUTION' AND rs.organization_id IS NOT NULL AND rs.organization_id = $4)
           OR (
             rs.scope = 'WORKSPACE'
             AND rs.workspace_id IS NOT NULL
             AND (
               EXISTS (
                 SELECT 1 FROM public.group_projects gp_ws
                 WHERE gp_ws.id = rs.workspace_id AND gp_ws.owner_id = $3
               )
               OR EXISTS (
                 SELECT 1 FROM public.project_members pm_ws
                 WHERE pm_ws.project_id = rs.workspace_id
                   AND pm_ws.user_id = $3
                   AND ${activeMembershipSql('pm_ws')}
               )
             )
           )
         )
       LIMIT 1`,
      [resourceType, resourceId, user.id, user.organizationId || null],
    );
    return Array.isArray(rows) && rows.length > 0;
  }

  /**
   * Lists resource IDs actively shared with the user for a specific resource type.
   */
  async listSharedResourceIds(
    user: Pick<AuthenticatedUser, 'id' | 'organizationId'>,
    resourceType: ShareResourceType,
  ): Promise<string[]> {
    if (!user?.id) return [];
    const rows = await this.dataSource.query(
      `SELECT DISTINCT rs.resource_id
       FROM public.resource_shares rs
       WHERE rs.resource_type = $1
         AND rs.revoked_at IS NULL
         AND (rs.expires_at IS NULL OR rs.expires_at > NOW())
         AND (
           rs.recipient_user_id = $2
           OR (rs.scope = 'INSTITUTION' AND rs.organization_id IS NOT NULL AND rs.organization_id = $3)
           OR (
             rs.scope = 'WORKSPACE'
             AND rs.workspace_id IS NOT NULL
             AND (
               EXISTS (
                 SELECT 1 FROM public.group_projects gp_ws
                 WHERE gp_ws.id = rs.workspace_id AND gp_ws.owner_id = $2
               )
               OR EXISTS (
                 SELECT 1 FROM public.project_members pm_ws
                 WHERE pm_ws.project_id = rs.workspace_id
                   AND pm_ws.user_id = $2
                   AND ${activeMembershipSql('pm_ws')}
               )
             )
           )
         )
       LIMIT 200`,
      [resourceType, user.id, user.organizationId || null],
    );
    if (!Array.isArray(rows)) return [];
    return rows.map((r: any) => String(r.resource_id)).filter(Boolean);
  }

  /**
   * Cascades revocation of explicit resource shares associated with a removed workspace member.
   */
  async revokeWorkspaceUserShares(
    workspaceId: string,
    userId: string,
    manager?: EntityManager,
  ): Promise<number> {
    const runner = manager ? manager.query.bind(manager) : this.dataSource.query.bind(this.dataSource);
    const result = await runner(
      `UPDATE public.resource_shares
       SET revoked_at = COALESCE(revoked_at, NOW())
       WHERE revoked_at IS NULL
         AND recipient_user_id = $2
         AND (
           (resource_type = 'project' AND resource_id = $1)
           OR workspace_id::text = $1
           OR (
             resource_type = 'workspace_document'
             AND resource_id IN (
               SELECT id::text FROM public.workspace_documents WHERE project_id::text = $1
             )
           )
           OR (
             resource_type = 'upload_artifact'
             AND resource_id IN (
               SELECT id::text FROM public.upload_artifacts WHERE workspace_id::text = $1
             )
           )
         )
       RETURNING id`,
      [workspaceId, userId],
    );
    return Array.isArray(result) ? result.length : 0;
  }

  /**
   * Revokes all active shares pointing to a deleted workspace or its child resources.
   */
  async revokeAllWorkspaceShares(
    workspaceId: string,
    manager?: EntityManager,
  ): Promise<number> {
    const runner = manager ? manager.query.bind(manager) : this.dataSource.query.bind(this.dataSource);
    const result = await runner(
      `UPDATE public.resource_shares
       SET revoked_at = COALESCE(revoked_at, NOW())
       WHERE revoked_at IS NULL
         AND (
           (resource_type = 'project' AND resource_id = $1)
           OR workspace_id::text = $1
           OR (
             resource_type = 'workspace_document'
             AND resource_id IN (
               SELECT id::text FROM public.workspace_documents WHERE project_id::text = $1
             )
           )
           OR (
             resource_type = 'upload_artifact'
             AND resource_id IN (
               SELECT id::text FROM public.upload_artifacts WHERE workspace_id::text = $1
             )
           )
         )
       RETURNING id`,
      [workspaceId],
    );
    return Array.isArray(result) ? result.length : 0;
  }
}
