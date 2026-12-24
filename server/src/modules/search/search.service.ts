import { Injectable, Inject } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AuthenticatedUser } from '../auth/guards/jwt-auth.guard';

export type SearchEntityType = 'opportunities' | 'people' | 'workspaces' | 'documents' | 'messages';

@Injectable()
export class SearchService {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}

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

    const [opportunities, people, workspaces, documents, messages] = await Promise.all([
      activeTypes.has('opportunities')
        ? this.dataSource
            .query(
              `SELECT id, title, organization, category, deadline
               FROM public.research_opportunities
               WHERE COALESCE(is_archived, FALSE) = FALSE
                 AND (title ILIKE $1 ESCAPE '\\' OR description ILIKE $1 ESCAPE '\\' OR organization ILIKE $1 ESCAPE '\\')
               ORDER BY created_at DESC
               LIMIT $2`,
              [pattern, limit],
            )
            .catch(() => [])
        : Promise.resolve([]),

      activeTypes.has('people')
        ? this.dataSource
            .query(
              `SELECT id, username, full_name, institution, role
               FROM public.users
               WHERE (status IS NULL OR status = 'ACTIVE')
                 AND (full_name ILIKE $1 ESCAPE '\\' OR username ILIKE $1 ESCAPE '\\' OR institution ILIKE $1 ESCAPE '\\')
               ORDER BY full_name ASC
               LIMIT $2`,
              [pattern, limit],
            )
            .catch(() => [])
        : Promise.resolve([]),

      activeTypes.has('workspaces')
        ? this.dataSource
            .query(
              `SELECT DISTINCT gp.id, gp.title, gp.description, gp.owner_id
               FROM public.group_projects gp
               LEFT JOIN public.project_members pm
                 ON pm.project_id = gp.id
                 AND pm.user_id = $2
                 AND pm.status = 'ACCEPTED'
                 AND (pm.expires_at IS NULL OR pm.expires_at > NOW())
               LEFT JOIN public.resource_shares rs
                 ON rs.resource_type = 'project'
                 AND rs.resource_id = gp.id::text
                 AND rs.revoked_at IS NULL
                 AND (rs.expires_at IS NULL OR rs.expires_at > NOW())
                 AND rs.recipient_user_id = $2
               WHERE (gp.owner_id = $2 OR pm.user_id IS NOT NULL OR rs.id IS NOT NULL)
                 AND (gp.title ILIKE $1 ESCAPE '\\' OR gp.description ILIKE $1 ESCAPE '\\')
               LIMIT $3`,
              [pattern, caller.id, limit],
            )
            .catch(() => [])
        : Promise.resolve([]),

      activeTypes.has('documents')
        ? this.dataSource
            .query(
              `SELECT DISTINCT wd.id, wd.title, wd.project_id, wd.updated_at
               FROM public.workspace_documents wd
               INNER JOIN public.group_projects gp ON gp.id = wd.project_id
               LEFT JOIN public.project_members pm
                 ON pm.project_id = gp.id
                 AND pm.user_id = $2
                 AND pm.status = 'ACCEPTED'
                 AND (pm.expires_at IS NULL OR pm.expires_at > NOW())
               LEFT JOIN public.resource_shares rs
                 ON rs.resource_type = 'workspace_document'
                 AND rs.resource_id = wd.id::text
                 AND rs.revoked_at IS NULL
                 AND (rs.expires_at IS NULL OR rs.expires_at > NOW())
                 AND rs.recipient_user_id = $2
               WHERE (gp.owner_id = $2 OR pm.user_id IS NOT NULL OR rs.id IS NOT NULL)
                 AND (wd.title ILIKE $1 ESCAPE '\\' OR wd.content ILIKE $1 ESCAPE '\\')
               ORDER BY wd.updated_at DESC
               LIMIT $3`,
              [pattern, caller.id, limit],
            )
            .catch(() => [])
        : Promise.resolve([]),

      activeTypes.has('messages')
        ? this.dataSource
            .query(
              `SELECT id, room_id, sender_name, LEFT(content, 160) AS snippet, created_at
               FROM public.chat_messages
               WHERE deleted_at IS NULL
                 AND (
                   room_id LIKE $2
                   OR room_id LIKE $3
                   OR room_id LIKE $4
                 )
                 AND content ILIKE $1 ESCAPE '\\'
               ORDER BY created_at DESC
               LIMIT $5`,
              [pattern, `dm:${caller.id}__%`, `dm:%__${caller.id}`, `scholar:${caller.id}:%`, limit],
            )
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    return {
      success: true,
      query: q,
      results: { opportunities, people, workspaces, documents, messages },
    };
  }
}
