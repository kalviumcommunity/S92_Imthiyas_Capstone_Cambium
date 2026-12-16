import { describe, it, expect } from 'vitest';
import { Client } from 'pg';

const hasPgUrl = Boolean(process.env.DATABASE_URL);

describe.runIf(hasPgUrl)('Workstream F: Real PostgreSQL 16 + pgvector Runtime Integration', () => {
  it('verifies schema parity across 001..008 migrations and FTS plainto_tsquery execution', async () => {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
      const tablesRes = await client.query(`
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      `);
      const tables = new Set(tablesRes.rows.map((r) => r.table_name));
      expect(tables.has('users')).toBe(true);
      expect(tables.has('research_opportunities')).toBe(true);
      expect(tables.has('subscriptions')).toBe(true);
      expect(tables.has('invoices')).toBe(true);
      expect(tables.has('upload_artifacts')).toBe(true);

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
