const { Client } = require('pg');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const localEnv = path.join(__dirname, '../.env');
const parentEnv = path.join(__dirname, '../../.env');
if (fs.existsSync(localEnv)) {
  require('dotenv').config({ path: localEnv });
} else if (fs.existsSync(parentEnv)) {
  require('dotenv').config({ path: parentEnv });
} else {
  require('dotenv').config();
}

function buildPgClient() {
  let host = process.env.POSTGRES_HOST || 'localhost';
  let port = parseInt(process.env.POSTGRES_PORT || '5432', 10);
  let user = process.env.POSTGRES_USER || 'postgres';
  let password = process.env.POSTGRES_PASSWORD || 'postgres';
  let database = process.env.POSTGRES_DB || 'cambium';

  if (process.env.DATABASE_URL) {
    try {
      const parsed = new URL(process.env.DATABASE_URL);
      if (parsed.hostname) host = parsed.hostname;
      if (parsed.port) port = parseInt(parsed.port, 10);
      if (parsed.username) user = decodeURIComponent(parsed.username);
      if (parsed.password) password = decodeURIComponent(parsed.password);
      if (parsed.pathname && parsed.pathname.length > 1) {
        database = parsed.pathname.replace(/^\//, '');
      }
    } catch {
      // Fallback to discrete parameters
    }
  }

  const isProd = process.env.NODE_ENV === 'production';
  const isSsl =
    process.env.DB_SSL === 'true' ||
    (isProd &&
      process.env.DB_SSL !== 'false' &&
      host !== 'localhost' &&
      host !== '127.0.0.1');

  const sslCa = process.env.DB_SSL_CA?.trim()
    ? process.env.DB_SSL_CA.replace(/\\n/g, '\n')
    : undefined;
  const rejectUnauthorized =
    process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true'
      ? true
      : process.env.DB_SSL_REJECT_UNAUTHORIZED === 'false'
        ? false
        : Boolean(sslCa);

  return {
    database,
    client: new Client({
      host,
      port,
      user,
      password,
      database,
      ssl: isSsl ? { rejectUnauthorized, ...(sslCa ? { ca: sslCa } : {}) } : undefined,
    }),
  };
}

function sha256(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function normalizeSql(content) {
  return content.replace(/\r\n/g, '\n');
}

async function runMigrations() {
  const statusOnly = process.argv.includes('--status');
  const strictChecksums =
    process.argv.includes('--strict') || process.env.STRICT_MIGRATION_CHECKSUMS === 'true';
  const migrationsDir = path.join(__dirname, '../src/database/migrations');

  if (!fs.existsSync(migrationsDir)) {
    console.log('No migrations directory found; nothing to apply.');
    return;
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const { client, database } = buildPgClient();
  await client.connect();

  // Stable 64-bit advisory lock key preventing concurrent replica migration races
  const MIGRATION_LOCK_KEY = '92847102938471';
  let lockAcquired = false;

  try {
    if (!statusOnly) {
      await client.query('SELECT pg_advisory_lock($1::bigint)', [MIGRATION_LOCK_KEY]);
      lockAcquired = true;
    }

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        checksum TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const existing = await client.query(
      'SELECT version, checksum, applied_at FROM schema_migrations ORDER BY version ASC',
    );
    const appliedMap = new Map(existing.rows.map((r) => [r.version, r]));

    let appliedNow = 0;
    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      const rawChecksum = sha256(sql);
      const checksum = sha256(normalizeSql(sql));
      const record = appliedMap.get(file);

      if (record) {
        if (record.checksum !== checksum && record.checksum !== rawChecksum) {
          if (strictChecksums) {
            throw new Error(
              `Migration drift detected for ${file}: recorded checksum ${record.checksum} != current ${checksum}`,
            );
          }

          if (statusOnly) {
            console.log(`  [DRIFT-IDEMPOTENT] ${file}`);
            continue;
          }

          console.warn(
            `  [RECONCILING] ${file} (checksum changed; re-applying idempotent migration)...`,
          );
          await client.query('BEGIN');
          try {
            await client.query(sql);
            await client.query(
              'UPDATE schema_migrations SET checksum = $1, applied_at = NOW() WHERE version = $2',
              [checksum, file],
            );
            await client.query('COMMIT');
            appliedNow += 1;
            console.log(`  [RECONCILED] ${file}`);
          } catch (err) {
            await client.query('ROLLBACK');
            throw new Error(`Migration ${file} reconciliation failed and was rolled back: ${err.message}`);
          }
          continue;
        }
        console.log(`  [APPLIED] ${file}`);
        continue;
      }

      if (statusOnly) {
        console.log(`  [PENDING] ${file}`);
        continue;
      }

      console.log(`  [APPLYING] ${file}...`);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)',
          [file, checksum],
        );
        await client.query('COMMIT');
        appliedNow += 1;
        console.log(`  [DONE] ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file} failed and was rolled back: ${err.message}`);
      }
    }

    if (!statusOnly) {
      console.log(
        `✅ Migration run complete on '${database}' (${appliedNow} newly applied, ${files.length} total tracked).`,
      );
    }
  } finally {
    if (lockAcquired) {
      await client.query('SELECT pg_advisory_unlock($1::bigint)', [MIGRATION_LOCK_KEY]).catch(() => {});
    }
    await client.end();
  }
}

if (require.main === module) {
  runMigrations().catch((err) => {
    console.error('❌ Migration execution failed:', err.message);
    process.exit(1);
  });
}

module.exports = runMigrations;
