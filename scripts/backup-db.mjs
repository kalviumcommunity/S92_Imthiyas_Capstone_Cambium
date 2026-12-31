#!/usr/bin/env node
/**
 * ==============================================================================
 * CAMBIUM RESEARCH PLATFORM — STREAMING DATABASE BACKUP CLI
 * - Prefers PostgreSQL-native `pg_dump --format=custom` with exported snapshot
 *   (`pg_export_snapshot()` -> `pg_dump --snapshot=<id>`) so manifest row counts
 *   match the dumped archive exactly.
 * - Falls back ONLY when `pg_dump` is absent to a bounded-batch streaming
 *   data-only export (`ORDER BY ctid`) honestly marked `COMPLETED_UNVERIFIED_DATA_ONLY`.
 * - Atomic `.tmp` staging + rename for both archive and manifest (`0600` mode).
 * - Hard-enforces TLS verification via `scripts/lib/db-tls.mjs` (RSK-08).
 * ==============================================================================
 */

import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import zlib from 'node:zlib';
import {
  BACKUP_LIFECYCLE,
  buildCleanLibpqEnv,
  buildScriptPgConfig,
  computeFileSha256Stream,
  preparePgSslRootCert,
  quoteIdent,
  safeUnlink,
  selectBackupsToPrune,
} from './lib/db-tls.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const require = createRequire(path.join(rootDir, 'server', 'package.json'));
let Client;
try {
  ({ Client } = require('pg'));
} catch {
  console.error('[ERROR] PostgreSQL client (pg) not found. Run npm --prefix server install');
  process.exit(1);
}

const BATCH_SIZE = Math.max(50, Math.min(parseInt(process.env.BACKUP_BATCH_SIZE || '500', 10), 5000));
const BACKUP_TIMEOUT_MS = Math.max(10_000, parseInt(process.env.BACKUP_TIMEOUT_MS || '600000', 10));
const PG_RESTORE_LIST_MAX_BUFFER = 50 * 1024 * 1024;

function getBackupDir(env = process.env) {
  return env.BACKUP_DIR ? path.resolve(env.BACKUP_DIR) : path.join(rootDir, 'backups');
}

function hasBinary(bin) {
  const probe = spawnSync(bin, ['--version'], { stdio: 'pipe', encoding: 'utf8' });
  return probe.status === 0;
}

function getBinaryVersion(bin) {
  const probe = spawnSync(bin, ['--version'], { stdio: 'pipe', encoding: 'utf8' });
  return probe.status === 0 ? (probe.stdout || '').trim() : null;
}

export function serializeSqlValue(v, colMeta) {
  if (v === null || v === undefined) return 'NULL';
  const udtName = (colMeta?.udtName || '').toLowerCase();
  const dataType = (colMeta?.dataType || '').toLowerCase();

  // Single backslash in SQL literal for standard_conforming_strings = on
  if (udtName === 'bytea' || Buffer.isBuffer(v)) {
    const buf = Buffer.isBuffer(v) ? v : Buffer.from(String(v), 'utf8');
    return `'\\x${buf.toString('hex')}'::bytea`;
  }
  if (udtName === 'jsonb' || udtName === 'json' || dataType === 'jsonb' || dataType === 'json') {
    const cast = udtName === 'json' || dataType === 'json' ? 'json' : 'jsonb';
    const jsonText = typeof v === 'string' ? v : JSON.stringify(v);
    return `'${jsonText.replace(/'/g, "''")}'::${cast}`;
  }
  if (udtName === 'vector') {
    const vecText = Array.isArray(v) ? `[${v.join(',')}]` : String(v);
    return `'${vecText.replace(/'/g, "''")}'::vector`;
  }
  if (v instanceof Date) return `'${v.toISOString()}'`;
  if (dataType === 'array' || udtName.startsWith('_') || Array.isArray(v)) {
    if (!Array.isArray(v)) return `'${String(v).replace(/'/g, "''")}'`;
    if (v.length === 0) return `'{}'`;
    const elemIsJson = udtName === '_jsonb' || udtName === '_json';
    const items = v.map((el) => {
      if (el === null || el === undefined) return 'NULL';
      if (elemIsJson) {
        const cast = udtName === '_json' ? 'json' : 'jsonb';
        return `'${JSON.stringify(el).replace(/'/g, "''")}'::${cast}`;
      }
      if (typeof el === 'boolean') return el ? 'true' : 'false';
      if (typeof el === 'number') return Number.isFinite(el) ? String(el) : `'${el}'`;
      if (Buffer.isBuffer(el)) return `'\\x${el.toString('hex')}'::bytea`;
      if (typeof el === 'object') return `'${JSON.stringify(el).replace(/'/g, "''")}'`;
      return `'${String(el).replace(/'/g, "''")}'`;
    });
    return `ARRAY[${items.join(', ')}]`;
  }
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : `'${v}'`;
  if (typeof v === 'bigint') return String(v);
  if (typeof v === 'object') return `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
  return `'${String(v).replace(/'/g, "''")}'`;
}

function writeChunk(stream, chunk) {
  if (stream.write(chunk)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onDrain = () => {
      stream.off('error', onError);
      resolve();
    };
    const onError = (err) => {
      stream.off('drain', onDrain);
      reject(err);
    };
    stream.once('drain', onDrain);
    stream.once('error', onError);
  });
}

function verifyGzipStreamReadable(filePath) {
  return new Promise((resolve, reject) => {
    const input = fs.createReadStream(filePath);
    const gunzip = zlib.createGunzip();
    let bytes = 0;
    gunzip.on('data', (chunk) => {
      bytes += chunk.length;
    });
    gunzip.once('end', () => resolve(bytes));
    input.once('error', reject);
    gunzip.once('error', reject);
    input.pipe(gunzip);
  });
}

function writeJsonAtomic(filePath, data) {
  const tmpMeta = `${filePath}.tmp.${crypto.randomUUID()}`;
  try {
    fs.writeFileSync(tmpMeta, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpMeta, filePath);
  } catch (err) {
    safeUnlink(tmpMeta);
    throw err;
  }
}

async function runPgDumpCustom(config, env, tmpArchivePath, finalArchivePath, snapshotId) {
  const args = [
    '--format=custom',
    '--compress=6',
    '--no-owner',
    '--no-privileges',
    ...(snapshotId ? ['--snapshot', snapshotId] : []),
    '--host', config.host,
    '--port', String(config.port),
    '--username', config.user,
    '--file', tmpArchivePath,
    config.database,
  ];
  const { caPath, cleanup } = preparePgSslRootCert(config.ssl, env);
  const childEnv = buildCleanLibpqEnv(env, {
    PGPASSWORD: config.password,
    PGSSLMODE: config.ssl ? (config.ssl.rejectUnauthorized ? 'verify-full' : 'require') : 'disable',
    ...(caPath ? { PGSSLROOTCERT: caPath } : {}),
  });

  try {
    await new Promise((resolve, reject) => {
      const child = spawn('pg_dump', args, { env: childEnv, stdio: ['ignore', 'pipe', 'pipe'] });
      let stderr = '';
      child.stderr.on('data', (d) => {
        stderr += d.toString();
      });
      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error(`pg_dump timed out after ${BACKUP_TIMEOUT_MS}ms`));
      }, BACKUP_TIMEOUT_MS);

      child.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.once('close', (code) => {
        clearTimeout(timer);
        if (code === 0) resolve();
        else reject(new Error(`pg_dump exited with code ${code}: ${stderr.trim()}`));
      });
    });

    if (!fs.existsSync(tmpArchivePath) || fs.statSync(tmpArchivePath).size === 0) {
      throw new Error('pg_dump produced an empty archive.');
    }

    fs.chmodSync(tmpArchivePath, 0o600);

    let tocVerified = false;
    if (hasBinary('pg_restore')) {
      const toc = spawnSync('pg_restore', ['--list', tmpArchivePath], {
        stdio: 'pipe',
        encoding: 'utf8',
        maxBuffer: PG_RESTORE_LIST_MAX_BUFFER,
      });
      if (toc.status !== 0 || !(toc.stdout || '').trim()) {
        throw new Error(`pg_restore --list TOC verification failed: ${(toc.stderr || '').trim()}`);
      }
      tocVerified = true;
    }

    fs.renameSync(tmpArchivePath, finalArchivePath);
    return { tocVerified };
  } finally {
    cleanup();
  }
}

async function collectInventory(client) {
  const tablesRes = await client.query(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name ASC;
  `);
  const tableNames = tablesRes.rows.map((r) => r.table_name);
  const tableRowCounts = {};
  let totalRows = 0;
  for (const t of tableNames) {
    const cRes = await client.query(`SELECT COUNT(*)::bigint AS c FROM public.${quoteIdent(t)}`);
    const cnt = parseInt(cRes.rows[0].c, 10);
    tableRowCounts[t] = cnt;
    totalRows += cnt;
  }
  let schemaVersion = null;
  try {
    const migReg = await client.query(`SELECT to_regclass('public.schema_migrations') AS oid`);
    if (migReg.rows[0]?.oid) {
      const mRes = await client.query(
        `SELECT version FROM public.schema_migrations ORDER BY version DESC LIMIT 1`,
      );
      schemaVersion = mRes.rows[0]?.version || null;
    }
  } catch {
    schemaVersion = null;
  }
  return { tableNames, tableRowCounts, totalRows, schemaVersion };
}

async function runBatchedLogicalFallback(client, tmpPath, finalPath, inventory) {
  const colsRes = await client.query(`
    SELECT table_name, column_name, data_type, udt_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
    ORDER BY table_name, ordinal_position;
  `);
  const columnMetaByTable = new Map();
  for (const col of colsRes.rows) {
    if (!columnMetaByTable.has(col.table_name)) columnMetaByTable.set(col.table_name, new Map());
    columnMetaByTable.get(col.table_name).set(col.column_name, {
      dataType: col.data_type,
      udtName: col.udt_name,
    });
  }

  const fkRes = await client.query(`
    SELECT cl.relname AS child_table, ref_cl.relname AS parent_table
    FROM pg_constraint con
    JOIN pg_class cl ON cl.oid = con.conrelid
    JOIN pg_class ref_cl ON ref_cl.oid = con.confrelid
    JOIN pg_namespace ns ON ns.oid = cl.relnamespace
    WHERE con.contype = 'f' AND ns.nspname = 'public'
  `);
  const deps = new Map(inventory.tableNames.map((t) => [t, new Set()]));
  for (const edge of fkRes.rows) {
    if (edge.child_table !== edge.parent_table && deps.has(edge.child_table) && deps.has(edge.parent_table)) {
      deps.get(edge.child_table).add(edge.parent_table);
    }
  }
  const orderedTables = [];
  const visited = new Set();
  const visit = (t, stack = new Set()) => {
    if (visited.has(t) || stack.has(t)) return;
    stack.add(t);
    for (const parent of deps.get(t) || []) visit(parent, stack);
    stack.delete(t);
    visited.add(t);
    orderedTables.push(t);
  };
  for (const t of inventory.tableNames) visit(t);

  const gzipStream = zlib.createGzip({ level: zlib.constants.Z_DEFAULT_COMPRESSION });
  const fileOut = fs.createWriteStream(tmpPath, { mode: 0o600 });
  const done = new Promise((resolve, reject) => {
    fileOut.once('finish', resolve);
    fileOut.once('error', reject);
    gzipStream.once('error', reject);
  });
  gzipStream.pipe(fileOut);

  let uncompressedBytes = 0;
  const emit = async (text) => {
    uncompressedBytes += Buffer.byteLength(text, 'utf8');
    await writeChunk(gzipStream, text);
  };

  await emit(`-- CAMBIUM LOGICAL DATA-ONLY FALLBACK BACKUP (NO DDL/TRIGGERS/RLS/SEQUENCES)\n`);
  await emit(`-- Generated At: ${new Date().toISOString()}\n`);
  await emit(`-- Isolation: REPEATABLE READ (READ ONLY)\n\n`);

  for (const table of orderedTables) {
    const rowCount = inventory.tableRowCounts[table] || 0;
    const tableCols = columnMetaByTable.get(table) || new Map();
    await emit(`-- Table: ${table} (${rowCount} rows)\n`);
    if (rowCount > 0) {
      // Deterministic physical tuple order inside REPEATABLE READ prevents duplicates/skips across pages.
      for (let offset = 0; offset < rowCount; offset += BATCH_SIZE) {
        const batchRes = await client.query(
          `SELECT * FROM public.${quoteIdent(table)} ORDER BY ctid LIMIT $1 OFFSET $2`,
          [BATCH_SIZE, offset],
        );
        for (const row of batchRes.rows) {
          const entries = Object.entries(row);
          const cols = entries.map(([cName]) => quoteIdent(cName)).join(', ');
          const vals = entries.map(([cName, v]) => serializeSqlValue(v, tableCols.get(cName))).join(', ');
          await emit(`INSERT INTO public.${quoteIdent(table)} (${cols}) VALUES (${vals});\n`);
        }
        if (batchRes.rows.length < BATCH_SIZE) break;
      }
    }
    await emit('\n');
  }

  gzipStream.end();
  await done;

  const verifiedBytes = await verifyGzipStreamReadable(tmpPath);
  if (verifiedBytes !== uncompressedBytes) {
    throw new Error(`Gzip round-trip byte mismatch (expected ${uncompressedBytes}, got ${verifiedBytes}).`);
  }

  fs.renameSync(tmpPath, finalPath);
  return { uncompressedBytes };
}

function uploadToS3OrThrow(archivePath, metaPath, s3Bucket) {
  if (!hasBinary('aws')) {
    throw new Error(
      `S3_BUCKET (${s3Bucket}) is configured, but 'aws' CLI is not installed. Refusing to report off-host backup success.`,
    );
  }
  const cleanBucket = s3Bucket.replace(/\/+$/, '');
  for (const f of [archivePath, metaPath]) {
    const target = `${cleanBucket}/${path.basename(f)}`;
    const res = spawnSync('aws', ['s3', 'cp', f, target, '--sse', 'AES256'], {
      stdio: 'pipe',
      encoding: 'utf8',
    });
    if (res.status !== 0) {
      throw new Error(`S3 upload failed for ${path.basename(f)}: ${(res.stderr || '').trim()}`);
    }
  }
}

export async function runBackup({ env = process.env, pgClient = null } = {}) {
  const startedAt = new Date();
  const backupDir = getBackupDir(env);
  if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });

  const config = buildScriptPgConfig(env);
  const ts = startedAt.toISOString().replace(/[:.]/g, '-').slice(0, 23);
  const suffix = crypto.randomBytes(3).toString('hex');
  const usePgDump = !pgClient && hasBinary('pg_dump') && env.FORCE_LOGICAL_FALLBACK !== 'true';
  const ext = usePgDump ? '.dump' : '.sql.gz';
  const archiveFile = `cambium_backup_${ts}_${suffix}${ext}`;
  const metaFile = `cambium_backup_${ts}_${suffix}.meta.json`;
  const tmpPath = path.join(backupDir, `${archiveFile}.tmp`);
  const finalPath = path.join(backupDir, archiveFile);
  const metaPath = path.join(backupDir, metaFile);

  const onSignal = (sig) => {
    safeUnlink(tmpPath);
    console.error(`[BACKUP INTERRUPTED] Received ${sig}; cleaned up temporary artifact.`);
    process.exit(130);
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);

  const client = pgClient || new Client(config);
  let inTransaction = false;
  let manifest = {
    backupId: `cambium-${ts}-${suffix}`,
    lifecycleState: BACKUP_LIFECYCLE.INITIATED,
    mode: usePgDump ? 'pg_dump_custom_full' : 'logical_data_only_fallback',
    includesSchema: usePgDump,
    restoreVerified: false,
    startedAt: startedAt.toISOString(),
    database: config.database,
    host: config.host,
    archiveFile,
  };

  try {
    await client.connect();
    manifest.lifecycleState = BACKUP_LIFECYCLE.RUNNING;
    await client.query('BEGIN READ ONLY ISOLATION LEVEL REPEATABLE READ;');
    inTransaction = true;
    const inventory = await collectInventory(client);

    let uncompressedBytes = null;
    let tocVerified = false;
    let pgDumpVersion = null;
    let snapshotSynchronized = false;

    if (usePgDump) {
      // Export the REPEATABLE READ snapshot so pg_dump sees the exact same rows as collectInventory.
      let snapshotId = null;
      try {
        const snapRes = await client.query('SELECT pg_export_snapshot() AS snap_id;');
        snapshotId = snapRes.rows[0]?.snap_id || null;
        snapshotSynchronized = Boolean(snapshotId);
      } catch {
        snapshotId = null;
      }
      pgDumpVersion = getBinaryVersion('pg_dump');
      const res = await runPgDumpCustom(config, env, tmpPath, finalPath, snapshotId);
      tocVerified = res.tocVerified;
      await client.query('COMMIT;');
      inTransaction = false;
    } else {
      const res = await runBatchedLogicalFallback(client, tmpPath, finalPath, inventory);
      uncompressedBytes = res.uncompressedBytes;
      snapshotSynchronized = true;
      await client.query('COMMIT;');
      inTransaction = false;
    }

    const compressedBytes = fs.statSync(finalPath).size;
    const sha256 = await computeFileSha256Stream(finalPath);
    const completedAt = new Date();

    manifest = {
      ...manifest,
      lifecycleState: usePgDump
        ? (tocVerified ? BACKUP_LIFECYCLE.VERIFIED : BACKUP_LIFECYCLE.COMPLETED)
        : BACKUP_LIFECYCLE.COMPLETED_UNVERIFIED_DATA_ONLY,
      pgDumpVersion,
      tocVerified,
      snapshotSynchronized,
      schemaVersion: inventory.schemaVersion,
      isolation: 'REPEATABLE READ',
      tableCount: inventory.tableNames.length,
      totalRows: inventory.totalRows,
      tableRowCounts: inventory.tableRowCounts,
      uncompressedBytes,
      compressedBytes,
      sha256,
      completedAt: completedAt.toISOString(),
      durationMs: completedAt.getTime() - startedAt.getTime(),
      storageLocation: 'local_disk_only',
    };

    if (env.S3_BUCKET && env.DRY_RUN !== 'true') {
      // Write manifest locally first with pending state so failed S3 upload never claims off-host success.
      writeJsonAtomic(metaPath, { ...manifest, storageLocation: 's3_upload_pending' });
      try {
        uploadToS3OrThrow(finalPath, metaPath, env.S3_BUCKET);
        manifest.storageLocation = env.S3_BUCKET;
        writeJsonAtomic(metaPath, manifest);
      } catch (uploadErr) {
        manifest.lifecycleState = BACKUP_LIFECYCLE.FAILED;
        manifest.storageLocation = 'local_disk_only_s3_failed';
        manifest.error = uploadErr.message;
        writeJsonAtomic(metaPath, manifest);
        throw uploadErr;
      }
    } else {
      writeJsonAtomic(metaPath, manifest);
    }

    const retentionDays = parseInt(env.BACKUP_RETENTION_DAYS || '7', 10);
    const minKeep = parseInt(env.BACKUP_MIN_KEEP || '2', 10);
    const metaFiles = fs
      .readdirSync(backupDir)
      .filter((f) => f.endsWith('.meta.json'))
      .map((f) => {
        const full = path.join(backupDir, f);
        return { name: f, full, mtimeMs: fs.statSync(full).mtimeMs };
      });
    const toPrune = selectBackupsToPrune(metaFiles, retentionDays, minKeep);
    let prunedCount = 0;
    for (const item of toPrune) {
      try {
        const m = JSON.parse(fs.readFileSync(item.full, 'utf8'));
        if (m.archiveFile) safeUnlink(path.join(backupDir, path.basename(m.archiveFile)));
        safeUnlink(item.full);
        prunedCount++;
      } catch {
        // Leave unreadable manifests for operator inspection
      }
    }

    manifest.prunedExpiredCount = prunedCount;
    console.log(JSON.stringify(manifest, null, 2));
    return manifest;
  } catch (err) {
    if (inTransaction) {
      await client.query('ROLLBACK;').catch(() => {});
    }
    safeUnlink(tmpPath);
    manifest.lifecycleState = BACKUP_LIFECYCLE.FAILED;
    manifest.error = err.message;
    console.error(JSON.stringify(manifest, null, 2));
    throw err;
  } finally {
    process.off('SIGINT', onSignal);
    process.off('SIGTERM', onSignal);
    await client.end().catch(() => {});
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  runBackup().catch(() => process.exit(1));
}
