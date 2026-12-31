#!/usr/bin/env node
/**
 * ==============================================================================
 * CAMBIUM RESEARCH PLATFORM — STREAMING DISASTER RECOVERY RESTORATION CLI
 * - Hard-enforces TLS verification via `scripts/lib/db-tls.mjs` (RSK-08).
 * - Blocks archive path traversal & symlink escape; verifies SHA-256 constant-time.
 * - Requires `.meta.json` manifest unless `--allow-unverified` is explicitly set.
 * - Streams `.sql.gz` decompression via readline with full stream error forwarding.
 * - Supports `.dump` via `pg_restore --single-transaction --exit-on-error`.
 * - Verifies post-restore row counts AND `schema_migrations` version parity.
 * ==============================================================================
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import zlib from 'node:zlib';
import {
  BACKUP_LIFECYCLE,
  buildCleanLibpqEnv,
  buildScriptPgConfig,
  computeFileSha256Stream,
  isLocalHost,
  preparePgSslRootCert,
  quoteIdent,
  resolveSafeArchivePath,
  timingSafeHexEqual,
} from './lib/db-tls.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const require = createRequire(path.join(rootDir, 'server', 'package.json'));
let Client;
try {
  ({ Client } = require('pg'));
} catch {
  console.error('[ERROR] PostgreSQL client (pg) not found.');
  process.exit(1);
}

const PG_RESTORE_TIMEOUT_MS = Math.max(10_000, parseInt(process.env.RESTORE_TIMEOUT_MS || '900000', 10));
const PG_RESTORE_LIST_MAX_BUFFER = 50 * 1024 * 1024;

function getBackupDir(env = process.env) {
  return env.BACKUP_DIR ? path.resolve(env.BACKUP_DIR) : path.join(rootDir, 'backups');
}

function parseArgs(argv) {
  const getVal = (prefix) => argv.find((a) => a.startsWith(prefix))?.slice(prefix.length) || null;
  return {
    archiveArg: getVal('--archive='),
    confirmTarget: getVal('--confirm-target='),
    verifyOnly: argv.includes('--verify-only') || argv.includes('--dry-run'),
    allowUnverified: argv.includes('--allow-unverified'),
    allowAbsolute: argv.includes('--allow-absolute'),
  };
}

function findLatestArchive(dir) {
  const archives = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.dump') || f.endsWith('.sql.gz'))
    .sort()
    .reverse();
  return archives[0] || null;
}

async function streamSqlGzRestore(client, archivePath) {
  const fileStream = fs.createReadStream(archivePath);
  const gunzip = zlib.createGunzip();
  let streamError = null;
  const onStreamErr = (err) => {
    streamError = err;
    gunzip.destroy(err);
  };
  fileStream.once('error', onStreamErr);
  gunzip.once('error', (err) => {
    streamError = err;
  });
  fileStream.pipe(gunzip);
  const rl = readline.createInterface({ input: gunzip, crlfDelay: Infinity });

  let buffer = '';
  let executedCount = 0;
  let inSingleQuote = false;
  let dollarTag = null;

  await client.query('BEGIN;');
  try {
    for await (const line of rl) {
      if (streamError) throw streamError;
      const trimmed = line.trim();
      if (!inSingleQuote && !dollarTag && (!trimmed || trimmed.startsWith('--'))) {
        continue;
      }

      let lastCodeChar = '';
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (!inSingleQuote && !dollarTag && ch === '-' && line[i + 1] === '-') break;
        if (dollarTag) {
          if (line.startsWith(dollarTag, i)) {
            i += dollarTag.length - 1;
            dollarTag = null;
          }
          continue;
        }
        if (ch === "'") {
          if (inSingleQuote && line[i + 1] === "'") i++;
          else inSingleQuote = !inSingleQuote;
          lastCodeChar = ch;
          continue;
        }
        if (!inSingleQuote && ch === '$') {
          const match = line.slice(i).match(/^\$[A-Za-z_0-9]*\$/);
          if (match) {
            dollarTag = match[0];
            i += dollarTag.length - 1;
            continue;
          }
        }
        if (!inSingleQuote && !/\s/.test(ch)) lastCodeChar = ch;
      }

      buffer += line + '\n';
      if (!inSingleQuote && !dollarTag && lastCodeChar === ';') {
        const stmt = buffer.trim();
        buffer = '';
        if (!stmt || stmt.startsWith('CREATE EXTENSION')) continue;
        await client.query(stmt);
        executedCount++;
      }
    }

    if (streamError) throw streamError;
    if (inSingleQuote || dollarTag) {
      throw new Error(
        `Unterminated ${dollarTag ? `dollar-quoted block (${dollarTag})` : 'single-quoted string'} in backup SQL.`,
      );
    }
    if (buffer.trim()) {
      await client.query(buffer.trim());
      executedCount++;
    }
    await client.query('COMMIT;');
    return executedCount;
  } catch (err) {
    await client.query('ROLLBACK;').catch(() => {});
    throw err;
  } finally {
    rl.close();
    fileStream.destroy();
  }
}

async function runPgRestoreCustom(config, env, archivePath) {
  const args = [
    '--single-transaction',
    '--exit-on-error',
    '--no-owner',
    '--no-privileges',
    '--clean',
    '--if-exists',
    '--host', config.host,
    '--port', String(config.port),
    '--username', config.user,
    '--dbname', config.database,
    archivePath,
  ];
  const { caPath, cleanup } = preparePgSslRootCert(config.ssl, env);
  const childEnv = buildCleanLibpqEnv(env, {
    PGPASSWORD: config.password,
    PGSSLMODE: config.ssl ? (config.ssl.rejectUnauthorized ? 'verify-full' : 'require') : 'disable',
    ...(caPath ? { PGSSLROOTCERT: caPath } : {}),
  });

  try {
    await new Promise((resolve, reject) => {
      const child = spawn('pg_restore', args, { env: childEnv, stdio: ['ignore', 'pipe', 'pipe'] });
      let stderr = '';
      child.stderr.on('data', (d) => {
        stderr += d.toString();
      });
      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error(`pg_restore timed out after ${PG_RESTORE_TIMEOUT_MS}ms`));
      }, PG_RESTORE_TIMEOUT_MS);

      child.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.once('close', (code) => {
        clearTimeout(timer);
        if (code === 0) resolve();
        else reject(new Error(`pg_restore exited with code ${code}: ${stderr.trim()}`));
      });
    });
  } finally {
    cleanup();
  }
}

async function verifyPostRestoreCounts(client, meta) {
  const mismatches = [];
  let checked = false;
  if (meta?.tableRowCounts && typeof meta.tableRowCounts === 'object') {
    checked = true;
    for (const [table, expectedCount] of Object.entries(meta.tableRowCounts)) {
      const reg = await client.query(`SELECT to_regclass($1) AS oid`, [`public.${table}`]);
      if (!reg.rows[0]?.oid) {
        mismatches.push({ table, expected: expectedCount, actual: null });
        continue;
      }
      const res = await client.query(`SELECT COUNT(*)::bigint AS cnt FROM public.${quoteIdent(table)}`);
      const actual = parseInt(res.rows[0].cnt, 10);
      if (actual !== expectedCount) {
        mismatches.push({ table, expected: expectedCount, actual });
      }
    }
  }
  if (meta?.schemaVersion) {
    checked = true;
    const migReg = await client.query(`SELECT to_regclass('public.schema_migrations') AS oid`);
    if (!migReg.rows[0]?.oid) {
      mismatches.push({ table: 'schema_migrations', expected: meta.schemaVersion, actual: null });
    } else {
      const mRes = await client.query(
        `SELECT version FROM public.schema_migrations ORDER BY version DESC LIMIT 1`,
      );
      const actualVer = mRes.rows[0]?.version || null;
      if (actualVer !== meta.schemaVersion) {
        mismatches.push({
          table: 'schema_migrations',
          expected: meta.schemaVersion,
          actual: actualVer,
        });
      }
    }
  }
  return { checked, mismatches };
}

export async function runRestore({ argv = process.argv.slice(2), env = process.env, pgClient = null } = {}) {
  const opts = parseArgs(argv);
  const backupDir = getBackupDir(env);
  if (!fs.existsSync(backupDir) && !opts.archiveArg) {
    throw new Error(`No backups directory found at ${backupDir}`);
  }

  const chosenArg = opts.archiveArg || findLatestArchive(backupDir);
  if (!chosenArg) {
    throw new Error('No .dump or .sql.gz archives found in backups/ directory.');
  }

  const archivePath = resolveSafeArchivePath(backupDir, chosenArg, opts.allowAbsolute);
  if (!archivePath.endsWith('.dump') && !archivePath.endsWith('.sql.gz')) {
    throw new Error(`Unsupported archive extension (expected .dump or .sql.gz): ${path.basename(archivePath)}`);
  }
  if (!fs.existsSync(archivePath)) {
    throw new Error(`Archive file not found: ${archivePath}`);
  }

  const metaPath = archivePath.replace(/\.(dump|sql\.gz)$/, '.meta.json');
  const actualHash = await computeFileSha256Stream(archivePath);
  let meta = null;

  if (fs.existsSync(metaPath)) {
    meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    if (!timingSafeHexEqual(meta.sha256, actualHash)) {
      throw new Error(
        `[${BACKUP_LIFECYCLE.CORRUPTED}] SHA-256 mismatch for ${path.basename(archivePath)} (manifest verification failed).`,
      );
    }
  } else if (!opts.allowUnverified) {
    throw new Error(
      `[${BACKUP_LIFECYCLE.RESTORE_REJECTED}] Missing manifest ${path.basename(metaPath)}. Refusing unverified restore (pass --allow-unverified only for local dev).`,
    );
  }

  if (opts.verifyOnly) {
    if (archivePath.endsWith('.dump')) {
      const toc = spawnSync('pg_restore', ['--list', archivePath], {
        stdio: 'pipe',
        encoding: 'utf8',
        maxBuffer: PG_RESTORE_LIST_MAX_BUFFER,
      });
      if (toc.status !== 0) {
        throw new Error(`pg_restore --list verification failed: ${(toc.stderr || '').trim()}`);
      }
    } else {
      await new Promise((resolve, reject) => {
        const input = fs.createReadStream(archivePath);
        const gunzip = zlib.createGunzip();
        input.once('error', reject);
        gunzip.once('error', reject);
        gunzip.once('end', resolve);
        input.pipe(gunzip);
        gunzip.resume();
      });
    }
    const result = {
      lifecycleState: BACKUP_LIFECYCLE.VERIFIED,
      verifyOnly: true,
      archive: path.basename(archivePath),
      sha256: actualHash,
      manifestPresent: Boolean(meta),
    };
    console.log(JSON.stringify(result, null, 2));
    return result;
  }

  const config = buildScriptPgConfig(env);
  const requiresConfirmation = env.NODE_ENV === 'production' || !isLocalHost(config.host);
  if (requiresConfirmation && opts.confirmTarget !== config.database) {
    throw new Error(
      `[${BACKUP_LIFECYCLE.RESTORE_REJECTED}] Refusing restore to ${config.database}@${config.host} without --confirm-target=${config.database}.`,
    );
  }

  const client = pgClient || new Client(config);
  try {
    await client.connect();
    let executedStatements = null;
    if (archivePath.endsWith('.dump')) {
      await runPgRestoreCustom(config, env, archivePath);
    } else {
      executedStatements = await streamSqlGzRestore(client, archivePath);
    }

    const postCheck = await verifyPostRestoreCounts(client, meta);
    if (postCheck.mismatches.length > 0) {
      throw new Error(
        `[${BACKUP_LIFECYCLE.RESTORE_REJECTED}] Post-restore verification mismatch: ${JSON.stringify(postCheck.mismatches)}`,
      );
    }

    const result = {
      lifecycleState: BACKUP_LIFECYCLE.VERIFIED,
      archive: path.basename(archivePath),
      database: config.database,
      sha256: actualHash,
      executedStatements,
      postRestoreRowCheck: postCheck.checked ? 'PASSED' : 'SKIPPED_NO_MANIFEST_COUNTS',
    };
    console.log(JSON.stringify(result, null, 2));
    return result;
  } finally {
    await client.end().catch(() => {});
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  runRestore().catch((err) => {
    console.error(`[RESTORE FAILED] ${err.message}`);
    process.exit(1);
  });
}
