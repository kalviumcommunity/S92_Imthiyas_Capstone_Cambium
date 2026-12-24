import { describe, it, expect } from 'vitest';
import { Client } from 'pg';

const hasPgUrl = Boolean(process.env.DATABASE_URL);

describe.runIf(hasPgUrl)('Workstream F: Real PostgreSQL 16 + pgvector Runtime Integration', () => {
  it('verifies schema parity across 001..014 migrations, RLS policies, and FTS plainto_tsquery execution', async () => {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
      const tablesRes = await client.query(`
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      `);
      const tables = new Set(tablesRes.rows.map((r) => r.table_name));
      for (const tbl of [
        'users',
        'research_opportunities',
        'subscriptions',
        'invoices',
        'upload_artifacts',
        'saved_searches',
        'workspace_documents',
        'workspace_document_revisions',
        'community_reports',
        'notification_preferences',
      ]) {
        expect(tables.has(tbl), `missing table ${tbl}`).toBe(true);
      }

      const orcidCol = await client.query(`
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'orcid_id'
      `);
      expect(orcidCol.rows.length).toBe(1);

      const policyRes = await client.query(`
        SELECT qual FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'community_reports' AND policyname = 'community_reports_reporter_or_mod'
      `);
      expect(policyRes.rows[0]?.qual || '').toContain('SuperAdmin');

      // WS2 migration 015 parity checks
      const outboxCols = await client.query(`
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'outbox_events'
          AND column_name IN ('next_attempt_at', 'locked_at')
      `);
      expect(outboxCols.rows.length).toBe(2);

      const wsIdx = await client.query(`
        SELECT indexname FROM pg_indexes
        WHERE schemaname = 'public' AND indexname IN ('uq_workspace_doc_revisions_doc_ver', 'uq_community_reports_open_reporter')
      `);
      expect(wsIdx.rows.length).toBe(2);

      const docPolicy = await client.query(`
        SELECT qual FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'workspace_documents' AND policyname = 'workspace_documents_member_isolation'
      `);
      expect(docPolicy.rows[0]?.qual || '').toContain('expires_at');

      // Hardening closure migration 016 parity checks
      for (const tbl of ['idempotency_keys', 'rate_limit_buckets']) {
        expect(tables.has(tbl), `missing migration 016 table ${tbl}`).toBe(true);
      }
      const embModelCol = await client.query(`
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'research_opportunities' AND column_name = 'embedding_model'
      `);
      expect(embModelCol.rows.length).toBe(1);

      // Migration 017 (blind peer review & CRediT matrix) parity checks
      for (const tbl of ['peer_review_evaluations', 'peer_review_credit_matrices']) {
        expect(tables.has(tbl), `missing migration 017 table ${tbl}`).toBe(true);
      }

      // Migration 018 (TOTP 2FA, per-device sessions, org invites) parity checks
      for (const tbl of ['user_sessions', 'organization_invites']) {
        expect(tables.has(tbl), `missing migration 018 table ${tbl}`).toBe(true);
      }
      const totpCols = await client.query(`
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users'
          AND column_name IN ('totp_secret', 'totp_enabled')
      `);
      expect(totpCols.rows.length).toBe(2);

      // Migration 019 (Milestone 02 resource sharing & peer review assignments) parity checks
      for (const tbl of ['resource_shares', 'peer_review_assignments']) {
        expect(tables.has(tbl), `missing migration 019 table ${tbl}`).toBe(true);
      }

      const ftsRes = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM research_opportunities WHERE to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, '')) @@ plainto_tsquery('english', $1)`,
        ['quantum'],
      );
      expect(typeof ftsRes.rows[0]?.cnt).toBe('number');
    } finally {
      await client.end();
    }
  });
});
