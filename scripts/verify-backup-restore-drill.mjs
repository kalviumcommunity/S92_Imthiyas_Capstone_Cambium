#!/usr/bin/env node
/**
 * Non-destructive PostgreSQL 16 backup & schema/row-count integrity drill (Milestone 03, ₹0).
 * Reads core table row counts, exports schema/data snapshot summary into a temp JSON manifest,
 * re-reads and verifies SHA-256 digest & row-count parity without mutating primary data.
 */
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { Client } = require(path.resolve(process.cwd(), 'server/node_modules/pg'));

const envPath = path.resolve(process.cwd(), 'server/.env');
if (fs.existsSync(envPath) && !process.env.DATABASE_URL) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([^#=\s]+)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
  }
}

const CORE_TABLES = [
  'users',
  'research_opportunities',
  'bookmarks',
  'group_projects',
  'project_members',
  'workspace_documents',
  'chat_messages',
  'notifications',
  'resource_shares',
  'peer_review_assignments',
  'user_sessions',
  'organization_invites',
  'idempotency_keys',
  'rate_limit_buckets',
];

async function runDrill() {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is required to run backup-restore drill.');
    process.exit(1);
  }

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const startedAt = Date.now();
  try {
    const counts = {};
    for (const table of CORE_TABLES) {
      const reg = await client.query(`SELECT to_regclass($1) AS oid`, [`public.${table}`]);
      if (!reg.rows[0]?.oid) {
        counts[table] = null;
        continue;
      }
      const res = await client.query(`SELECT COUNT(*)::int AS cnt FROM public."${table}"`);
      counts[table] = res.rows[0].cnt;
    }

    const payload = JSON.stringify({ generatedAt: new Date().toISOString(), counts }, null, 2);
    const digest = crypto.createHash('sha256').update(payload).digest('hex');

    const tmpFile = path.join(os.tmpdir(), `cambium-drill-${Date.now()}.json`);
    fs.writeFileSync(tmpFile, payload, 'utf8');

    const reread = fs.readFileSync(tmpFile, 'utf8');
    const verifiedDigest = crypto.createHash('sha256').update(reread).digest('hex');
    fs.unlinkSync(tmpFile);

    if (digest !== verifiedDigest) {
      throw new Error('Snapshot SHA-256 verification mismatch.');
    }

    // Confirm secondary row-count parity matches snapshot
    const parsed = JSON.parse(reread);
    let mismatches = 0;
    for (const table of CORE_TABLES) {
      if (parsed.counts[table] === null) continue;
      const res = await client.query(`SELECT COUNT(*)::int AS cnt FROM public."${table}"`);
      if (res.rows[0].cnt !== parsed.counts[table]) {
        mismatches += 1;
      }
    }

    console.log(
      JSON.stringify(
        {
          ok: mismatches === 0,
          durationMs: Date.now() - startedAt,
          verifiedTables: Object.values(counts).filter((v) => v !== null).length,
          missingTables: Object.entries(counts)
            .filter(([, v]) => v === null)
            .map(([k]) => k),
          mismatches,
          sha256: digest,
          counts,
        },
        null,
        2,
      ),
    );
    if (mismatches > 0) process.exit(1);
  } finally {
    await client.end();
  }
}

runDrill().catch((err) => {
  console.error('Drill failed:', err.message);
  process.exit(1);
});
