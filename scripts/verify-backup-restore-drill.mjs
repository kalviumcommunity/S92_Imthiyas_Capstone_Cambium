#!/usr/bin/env node
/**
 * Cambium PostgreSQL 16 Backup & Recovery Drill.
 *
 * Modes:
 * - `--mode=snapshot-check` (read-only): checks core table counts and verifies
 *   the latest local backup manifest exists, passes SHA-256, and reports age.
 *   Does NOT claim `restoreVerified: true`.
 * - `--mode=full-restore`: runs `backup-db.mjs`, restores into an ISOLATED
 *   disposable `RESTORE_TEST_DATABASE_URL` (refuses to run if identical to
 *   `DATABASE_URL`), verifies row counts & migration history, and reports
 *   honest `restoreVerified: true | false`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  buildScriptPgConfig,
  computeFileSha256Stream,
  samePgTarget,
  timingSafeHexEqual,
} from './lib/db-tls.mjs';
import { runBackup } from './backup-db.mjs';
import { runRestore } from './restore-db.mjs';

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
  'upload_artifacts',
  'document_chunks',
  'audit_logs',
  'subscriptions',
  'invoices',
  'credit_transactions',
  'organization_invites',
  'institution_memberships',
];

async function runDrill() {
  const modeArg = process.argv.find((a) => a.startsWith('--mode='))?.slice('--mode='.length);
  const mode = modeArg || (process.env.RESTORE_TEST_DATABASE_URL ? 'full-restore' : 'snapshot-check');
  const backupDir = process.env.BACKUP_DIR
    ? path.resolve(process.env.BACKUP_DIR)
    : path.resolve(process.cwd(), 'backups');
  const startedAt = Date.now();

  if (mode === 'full-restore') {
    if (!process.env.DATABASE_URL || !process.env.RESTORE_TEST_DATABASE_URL) {
      throw new Error('full-restore mode requires both DATABASE_URL and isolated RESTORE_TEST_DATABASE_URL.');
    }
    if (samePgTarget(process.env.DATABASE_URL, process.env.RESTORE_TEST_DATABASE_URL, process.env)) {
      throw new Error('Safety block: RESTORE_TEST_DATABASE_URL targets the same (host, port, database) as DATABASE_URL.');
    }

    const backupManifest = await runBackup({ env: process.env });
    const targetCfg = buildScriptPgConfig({
      ...process.env,
      DATABASE_URL: process.env.RESTORE_TEST_DATABASE_URL,
    });
    const restoreResult = await runRestore({
      argv: [`--archive=${backupManifest.archiveFile}`, `--confirm-target=${targetCfg.database}`],
      env: { ...process.env, DATABASE_URL: process.env.RESTORE_TEST_DATABASE_URL },
    });

    console.log(
      JSON.stringify(
        {
          ok: restoreResult.postRestoreRowCheck === 'PASSED',
          mode: 'full-restore',
          restoreVerified: restoreResult.postRestoreRowCheck === 'PASSED',
          durationMs: Date.now() - startedAt,
          backupId: backupManifest.backupId,
          archiveFile: backupManifest.archiveFile,
          backupMode: backupManifest.mode,
          postRestoreRowCheck: restoreResult.postRestoreRowCheck,
        },
        null,
        2,
      ),
    );
    return;
  }

  // Read-only snapshot-check mode (honestly reports restoreVerified: false)
  const pgConfig = buildScriptPgConfig(process.env);
  const client = new Client(pgConfig);
  await client.connect();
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

    let latestBackup = null;
    if (fs.existsSync(backupDir)) {
      const metas = fs
        .readdirSync(backupDir)
        .filter((f) => f.endsWith('.meta.json'))
        .sort()
        .reverse();
      if (metas.length > 0) {
        const meta = JSON.parse(fs.readFileSync(path.join(backupDir, metas[0]), 'utf8'));
        const archPath = path.join(backupDir, path.basename(meta.archiveFile || ''));
        const exists = Boolean(meta.archiveFile && fs.existsSync(archPath));
        const shaOk = exists ? timingSafeHexEqual(meta.sha256, await computeFileSha256Stream(archPath)) : false;
        latestBackup = {
          backupId: meta.backupId,
          lifecycleState: meta.lifecycleState,
          mode: meta.mode,
          archiveExists: exists,
          sha256Valid: shaOk,
          ageHours: meta.completedAt
            ? Number(((Date.now() - new Date(meta.completedAt).getTime()) / 3_600_000).toFixed(2))
            : null,
        };
      }
    }

    console.log(
      JSON.stringify(
        {
          ok: true,
          mode: 'snapshot-check',
          restoreVerified: false,
          note: 'Read-only inventory and archive checksum check only; run --mode=full-restore with RESTORE_TEST_DATABASE_URL to verify restoration.',
          durationMs: Date.now() - startedAt,
          verifiedTables: Object.values(counts).filter((v) => v !== null).length,
          missingTables: Object.entries(counts)
            .filter(([, v]) => v === null)
            .map(([k]) => k),
          latestBackup,
          counts,
        },
        null,
        2,
      ),
    );
  } finally {
    await client.end();
  }
}

runDrill().catch((err) => {
  console.error('Drill failed:', err.message);
  process.exit(1);
});
