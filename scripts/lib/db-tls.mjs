/**
 * Shared TLS, archive path safety, constant-time digest, and backup lifecycle helpers
 * for Cambium operational database scripts (backup-db, restore-db, verify-db, drill).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const BACKUP_LIFECYCLE = Object.freeze({
  INITIATED: 'INITIATED',
  RUNNING: 'RUNNING',
  COMPLETED: 'COMPLETED',
  COMPLETED_UNVERIFIED_DATA_ONLY: 'COMPLETED_UNVERIFIED_DATA_ONLY',
  VERIFIED: 'VERIFIED',
  RETAINED: 'RETAINED',
  FAILED: 'FAILED',
  INTERRUPTED: 'INTERRUPTED',
  CORRUPTED: 'CORRUPTED',
  EXPIRED: 'EXPIRED',
  RESTORE_REJECTED: 'RESTORE_REJECTED',
});

export function isLocalHost(host) {
  if (!host) return false;
  const h = String(host).trim().toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
}

export function normalizeHost(host) {
  if (!host) return 'localhost';
  const h = String(host).trim().toLowerCase();
  if (isLocalHost(h)) return 'localhost';
  return h;
}

export function quoteIdent(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

/**
 * Resolves PostgreSQL TLS options fail-closed:
 * - Certificate verification defaults to `true` in ALL environments.
 * - In `NODE_ENV=production`, `DB_SSL_REJECT_UNAUTHORIZED=false` is IGNORED (hard-enforced `true`).
 * - In `NODE_ENV=production` on remote hosts, `DB_SSL=false` is IGNORED (fail-closed TLS).
 * - Missing `DB_SSL_CA_PATH` throws explicitly instead of silently falling back.
 */
export function resolveScriptPgSsl(env = process.env, host = 'localhost') {
  const isProd = env.NODE_ENV === 'production';
  const remoteProd = isProd && !isLocalHost(host);
  const sslExplicitlyOff = env.DB_SSL === 'false';
  const shouldUseSsl =
    remoteProd || env.DB_SSL === 'true' || (isProd && !sslExplicitlyOff && !isLocalHost(host));

  if (!shouldUseSsl) return false;

  const requestedReject = env.DB_SSL_REJECT_UNAUTHORIZED !== 'false';
  const rejectUnauthorized = isProd ? true : requestedReject;

  const sslConfig = { rejectUnauthorized };

  if (env.DB_SSL_CA_PATH && String(env.DB_SSL_CA_PATH).trim()) {
    const caPath = String(env.DB_SSL_CA_PATH).trim();
    if (!fs.existsSync(caPath)) {
      throw new Error(`DB_SSL_CA_PATH file does not exist: ${caPath}`);
    }
    sslConfig.ca = fs.readFileSync(caPath, 'utf8');
  } else if (env.DB_SSL_CA && String(env.DB_SSL_CA).trim()) {
    sslConfig.ca = String(env.DB_SSL_CA).replace(/\\n/g, '\n');
  }

  return sslConfig;
}

/**
 * Materializes an inline CA PEM to a temporary 0600 file for libpq tools (`pg_dump`/`pg_restore`).
 * Returns `{ caPath, cleanup }`.
 */
export function preparePgSslRootCert(sslConfig, env = process.env) {
  if (!sslConfig || !sslConfig.ca) {
    return { caPath: null, cleanup: () => {} };
  }
  if (env.DB_SSL_CA_PATH && fs.existsSync(env.DB_SSL_CA_PATH)) {
    return { caPath: String(env.DB_SSL_CA_PATH).trim(), cleanup: () => {} };
  }
  const tmpCa = path.join(os.tmpdir(), `cambium-pg-ca-${process.pid}-${crypto.randomUUID()}.pem`);
  fs.writeFileSync(tmpCa, sslConfig.ca, { encoding: 'utf8', mode: 0o600 });
  return {
    caPath: tmpCa,
    cleanup: () => safeUnlink(tmpCa),
  };
}

/**
 * Strips ambient libpq env vars that could override explicit CLI host/TLS arguments.
 */
export function buildCleanLibpqEnv(baseEnv, extra = {}) {
  const clean = { ...baseEnv };
  delete clean.PGSERVICE;
  delete clean.PGSERVICEFILE;
  delete clean.PGHOSTADDR;
  delete clean.PGHOST;
  delete clean.PGPORT;
  delete clean.PGUSER;
  delete clean.PGDATABASE;
  delete clean.PGPASSFILE;
  return { ...clean, ...extra };
}

/**
 * Builds a pg Client config object from DATABASE_URL or POSTGRES_* env vars with safe TLS.
 */
export function buildScriptPgConfig(env = process.env) {
  let host = env.POSTGRES_HOST || 'localhost';
  let port = parseInt(env.POSTGRES_PORT || '5432', 10);
  let user = env.POSTGRES_USER || 'postgres';
  let password = env.POSTGRES_PASSWORD;
  let database = env.POSTGRES_DB || 'cambium';

  if (env.DATABASE_URL) {
    const url = new URL(env.DATABASE_URL);
    if (url.hostname) host = url.hostname;
    port = url.port ? parseInt(url.port, 10) : 5432;
    if (url.username) user = decodeURIComponent(url.username);
    if (url.password) password = decodeURIComponent(url.password);
    if (url.pathname && url.pathname.length > 1) {
      database = decodeURIComponent(url.pathname.replace(/^\//, ''));
    }
  } else if (!password) {
    throw new Error('POSTGRES_PASSWORD or DATABASE_URL environment variable must be set.');
  }

  return {
    host,
    port,
    user,
    password,
    database,
    ssl: resolveScriptPgSsl(env, host),
    connectionTimeoutMillis: 10_000,
  };
}

/**
 * Compares two PostgreSQL connection URLs by normalized `(host, port, database)`
 * so query-string differences, scheme aliases, or loopback aliases cannot bypass safety blocks.
 */
export function samePgTarget(urlA, urlB, env = process.env) {
  const a = buildScriptPgConfig({ ...env, DATABASE_URL: urlA });
  const b = buildScriptPgConfig({ ...env, DATABASE_URL: urlB });
  return (
    normalizeHost(a.host) === normalizeHost(b.host) &&
    Number(a.port) === Number(b.port) &&
    String(a.database).toLowerCase() === String(b.database).toLowerCase()
  );
}

/**
 * Constant-time SHA-256 hex digest comparison.
 */
export function timingSafeHexEqual(expectedHex, actualHex) {
  if (typeof expectedHex !== 'string' || typeof actualHex !== 'string') return false;
  const a = expectedHex.trim().toLowerCase();
  const b = actualHex.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(a) || !/^[a-f0-9]{64}$/.test(b)) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

/**
 * Ensures archive names cannot escape `backupDir` via `../` or symlinks.
 */
export function resolveSafeArchivePath(backupDir, archiveArg, allowAbsolute = false) {
  if (!archiveArg || typeof archiveArg !== 'string') {
    throw new Error('Archive filename must be a non-empty string.');
  }
  if (archiveArg.includes('\0')) {
    throw new Error('Invalid null byte in archive path.');
  }
  const baseDir = path.resolve(backupDir);
  let resolved;
  if (path.isAbsolute(archiveArg)) {
    if (!allowAbsolute) {
      throw new Error('Absolute archive paths are not allowed without --allow-absolute.');
    }
    resolved = path.resolve(archiveArg);
  } else {
    resolved = path.resolve(baseDir, archiveArg);
    if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) {
      throw new Error(`Path traversal rejected for archive argument: ${archiveArg}`);
    }
  }

  // Reject symlinks and verify realpath containment when the target exists.
  if (fs.existsSync(resolved)) {
    const stat = fs.lstatSync(resolved);
    if (stat.isSymbolicLink()) {
      throw new Error(`Symlink archive paths are rejected: ${archiveArg}`);
    }
    if (!allowAbsolute && fs.existsSync(baseDir)) {
      const realBase = fs.realpathSync(baseDir);
      const realTarget = fs.realpathSync(resolved);
      if (realTarget !== realBase && !realTarget.startsWith(realBase + path.sep)) {
        throw new Error(`Archive realpath escapes backup directory: ${archiveArg}`);
      }
    }
  }
  return resolved;
}

/**
 * Streaming SHA-256 hash computation without buffering the file in RAM.
 */
export function computeFileSha256Stream(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.once('end', () => resolve(hash.digest('hex')));
    stream.once('error', reject);
  });
}

/**
 * Removes a temporary file if it still exists (best-effort, never throws).
 */
export function safeUnlink(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Best-effort cleanup
  }
}

/**
 * Computes which backup manifests/archives may be pruned while ALWAYS keeping at least
 * `minKeep` most recent backups regardless of age.
 */
export function selectBackupsToPrune(entries, retentionDays = 7, minKeep = 2, nowMs = Date.now()) {
  const maxAgeMs = Math.max(1, Number(retentionDays) || 7) * 24 * 60 * 60 * 1000;
  const keepFloor = Math.max(0, Number(minKeep) || 0);
  const sorted = [...entries].sort((a, b) => b.mtimeMs - a.mtimeMs);
  const toPrune = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i < keepFloor) continue;
    if (nowMs - sorted[i].mtimeMs > maxAgeMs) {
      toPrune.push(sorted[i]);
    }
  }
  return toPrune;
}
