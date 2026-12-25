import { Injectable, Inject, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { activeMembershipSql } from '../../common/authz/active-membership.util';

export type SearchEntityType = 'opportunities' | 'people' | 'workspaces' | 'documents' | 'messages';

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}

  private async runSearchQuery<T = any>(
    tableName: string,
    sql: string,
    params: any[],
  ): Promise<T[]> {
    try {
      const rows = await this.dataSource.query(sql, params);
      return Array.isArray(rows) ? rows : [];
    } catch (err: any) {
      const pgCode = err?.code || err?.driverError?.code;
      this.logger.error(
        JSON.stringify({
          event: 'search_query_failed',
          table: tableName,
          code: pgCode || 'UNKNOWN',
          message: err?.message || String(err),
        }),
      );
      // Only tolerate missing optional tables (42P01 undefined_table); rethrow unexpected failures
      if (pgCode === '42P01') {
        return [];
      }
      throw err;
    }
  }

  /**
   * Permission-aware cross-platform search.
   * Never discloses titles, snippets, metadata, or IDs for private, non-member, or revoked resources.
   */
  async search(
    caller: AuthenticatedUser,
    rawQuery: string,
    types?: SearchEntityType[],
    limitRaw = 8,
  ) {
    const q = (rawQuery || '').trim();
    if (q.length < 2) {
      return {
        success: true,
        query: q,
        results: { opportunities: [], people: [], workspaces: [], documents: [], messages: [] },
      };
    }

    const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    const limit = Math.min(Math.max(Math.round(limitRaw), 1), 25);
    const activeTypes = new Set<SearchEntityType>(
      types && types.length > 0
        ? types
        : ['opportunities', 'people', 'workspaces', 'documents', 'messages'],
    );
    const callerOrgId = caller.organizationId || null;
    const activePm = activeMembershipSql('pm');
    const activePmWs = activeMembershipSql('pm_ws');
    const activePmMsg = activeMembershipSql('pm_msg');

    const [opportunities, people, workspaces, documents, messages] = await Promise.all([
      activeTypes.has('opportunities')
        ? this.runSearchQuery(
            'research_opportunities',
            `SELECT id, title, organization, category, deadline
             FROM public.research_opportunities
             WHERE COALESCE(is_archived, FALSE) = FALSE
               AND (title ILIKE $1 ESCAPE '\\' OR description ILIKE $1 ESCAPE '\\' OR organization ILIKE $1 ESCAPE '\\')
             ORDER BY created_at DESC
             LIMIT $2`,
            [pattern, limit],
          )
        : Promise.resolve([]),

      activeTypes.has('people')
        ? this.runSearchQuery(
            'users',
            `SELECT id, username, full_name, institution, role
             FROM public.users
             WHERE (status IS NULL OR status = 'ACTIVE')
               AND (full_name ILIKE $1 ESCAPE '\\' OR username ILIKE $1 ESCAPE '\\' OR institution ILIKE $1 ESCAPE '\\')
             ORDER BY full_name ASC
             LIMIT $2`,
            [pattern, limit],
          )
        : Promise.resolve([]),

      activeTypes.has('workspaces')
        ? this.runSearchQuery(
            'group_projects',
            `SELECT DISTINCT gp.id, gp.title, gp.description, gp.owner_id
             FROM public.group_projects gp
             LEFT JOIN public.project_members pm
               ON pm.project_id = gp.id
               AND pm.user_id = $2
               AND ${activePm}
             LEFT JOIN public.resource_shares rs
               ON rs.resource_type = 'project'
               AND rs.resource_id = gp.id::text
               AND rs.revoked_at IS NULL
               AND (rs.expires_at IS NULL OR rs.expires_at > NOW())
               AND (
                 rs.recipient_user_id = $2
                 OR (rs.scope = 'INSTITUTION' AND rs.organization_id IS NOT NULL AND rs.organization_id = $4)
                 OR (
                   rs.scope = 'WORKSPACE'
                   AND rs.workspace_id IS NOT NULL
                   AND (
                     EXISTS (SELECT 1 FROM public.group_projects gp_ws WHERE gp_ws.id = rs.workspace_id AND gp_ws.owner_id = $2)
                     OR EXISTS (
                       SELECT 1 FROM public.project_members pm_ws
                       WHERE pm_ws.project_id = rs.workspace_id
                         AND pm_ws.user_id = $2
                         AND ${activePmWs}
                     )
                   )
                 )
               )
             WHERE (gp.owner_id = $2 OR pm.user_id IS NOT NULL OR rs.id IS NOT NULL)
               AND (gp.title ILIKE $1 ESCAPE '\\' OR gp.description ILIKE $1 ESCAPE '\\')
             LIMIT $3`,
            [pattern, caller.id, limit, callerOrgId],
          )
        : Promise.resolve([]),

      activeTypes.has('documents')
        ? this.runSearchQuery(
            'workspace_documents',
            `SELECT DISTINCT wd.id, wd.title, wd.project_id, wd.updated_at
             FROM public.workspace_documents wd
             INNER JOIN public.group_projects gp ON gp.id = wd.project_id
             LEFT JOIN public.project_members pm
               ON pm.project_id = gp.id
               AND pm.user_id = $2
               AND ${activePm}
             LEFT JOIN public.resource_shares rs
               ON rs.resource_type = 'workspace_document'
               AND rs.resource_id = wd.id::text
               AND rs.revoked_at IS NULL
               AND (rs.expires_at IS NULL OR rs.expires_at > NOW())
               AND (
                 rs.recipient_user_id = $2
                 OR (rs.scope = 'INSTITUTION' AND rs.organization_id IS NOT NULL AND rs.organization_id = $4)
                 OR (
                   rs.scope = 'WORKSPACE'
                   AND rs.workspace_id IS NOT NULL
                   AND (
                     EXISTS (SELECT 1 FROM public.group_projects gp_ws WHERE gp_ws.id = rs.workspace_id AND gp_ws.owner_id = $2)
                     OR EXISTS (
                       SELECT 1 FROM public.project_members pm_ws
                       WHERE pm_ws.project_id = rs.workspace_id
                         AND pm_ws.user_id = $2
                         AND ${activePmWs}
                     )
                   )
                 )
               )
             WHERE (gp.owner_id = $2 OR pm.user_id IS NOT NULL OR rs.id IS NOT NULL)
               AND (wd.title ILIKE $1 ESCAPE '\\' OR wd.content ILIKE $1 ESCAPE '\\')
             ORDER BY wd.updated_at DESC
             LIMIT $3`,
            [pattern, caller.id, limit, callerOrgId],
          )
        : Promise.resolve([]),

      activeTypes.has('messages')
        ? this.runSearchQuery(
            'chat_messages',
            `SELECT m.id, m.room_id, m.sender_name, LEFT(m.content, 160) AS snippet, m.created_at
             FROM public.chat_messages m
             WHERE m.deleted_at IS NULL
               AND (
                 m.room_id LIKE $2
                 OR m.room_id LIKE $3
                 OR m.room_id LIKE $4
                 OR m.room_id = $5
                 OR (
                   (m.room_id LIKE 'project:%' OR m.room_id LIKE 'workspace:%')
                   AND EXISTS (
                     SELECT 1
                     FROM public.group_projects gp_msg
                     LEFT JOIN public.project_members pm_msg
                       ON pm_msg.project_id = gp_msg.id
                       AND pm_msg.user_id = $6
                       AND ${activePmMsg}
                     WHERE (
                       m.room_id = 'project:' || gp_msg.id::text
                       OR m.room_id = 'workspace:' || gp_msg.id::text
                     )
                     AND (gp_msg.owner_id = $6 OR pm_msg.user_id IS NOT NULL)
                   )
                 )
               )
               AND m.content ILIKE $1 ESCAPE '\\'
             ORDER BY m.created_at DESC
             LIMIT $7`,
            [
              pattern,
              `dm:${caller.id}__%`,
              `dm:%__${caller.id}`,
              `scholar:${caller.id}:%`,
              `inbox:${caller.id}`,
              caller.id,
              limit,
            ],
          )
        : Promise.resolve([]),
    ]);

    return {
      success: true,
      query: q,
      results: { opportunities, people, workspaces, documents, messages },
    };
  }
}
