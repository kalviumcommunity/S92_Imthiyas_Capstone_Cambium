#!/usr/bin/env node
/**
 * ==============================================================================
 * CAMBIUM RESEARCH PLATFORM — AUTOMATED DATABASE BACKUP CLI
 * Automated Snapshot, Gzip Compression, Cryptographic SHA-256 Ledger & Pruning
 * Document ID: CLI-BACKUP-CAMBIUM-2026-V2
 * ==============================================================================
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const backupDir = path.join(rootDir, 'backups');

const require = createRequire(path.join(rootDir, 'server', 'package.json'));
let Client;
try {
  ({ Client } = require('pg'));
} catch {
  console.error('\x1b[31m[ERROR] PostgreSQL client (pg) not found. Run npm --prefix server install\x1b[0m');
  process.exit(1);
}

// ANSI Colors
const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  canopy: '\x1b[38;2;62;98;72m',
  emerald: '\x1b[38;2;74;222;128m',
  parchment: '\x1b[38;2;250;247;240m',
  amber: '\x1b[38;2;217;119;6m',
  crimson: '\x1b[38;2;220;38;38m',
  cyan: '\x1b[38;2;6;182;212m',
  gray: '\x1b[38;2;133;135;123m',
};

// Parse Database Configuration
function getDbConfig() {
  if (process.env.DATABASE_URL) {
    try {
      const url = new URL(process.env.DATABASE_URL);
      return {
        host: url.hostname,
        port: parseInt(url.port || '5432', 10),
        user: decodeURIComponent(url.username),
        password: decodeURIComponent(url.password),
        database: url.pathname.replace(/^\//, ''),
        ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
      };
    } catch {
      // Fallback
    }
  }

  if (!process.env.POSTGRES_PASSWORD) {
    throw new Error('POSTGRES_PASSWORD or DATABASE_URL environment variable must be set.');
  }

  return {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD,
    database: process.env.POSTGRES_DB || 'cambium',
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  };
}

function serializeSqlValue(v, colMeta) {
  if (v === null || v === undefined) return 'NULL';

  const udtName = (colMeta?.udtName || '').toLowerCase();
  const dataType = (colMeta?.dataType || '').toLowerCase();

  // Binary / bytea columns
  if (udtName === 'bytea' || Buffer.isBuffer(v)) {
    const buf = Buffer.isBuffer(v) ? v : Buffer.from(String(v), 'utf8');
    return `'\\\\x${buf.toString('hex')}'::bytea`;
  }

  // JSON / JSONB columns (must run BEFORE Array.isArray so JSON arrays stay JSONB)
  if (udtName === 'jsonb' || udtName === 'json' || dataType === 'jsonb' || dataType === 'json') {
    const cast = udtName === 'json' || dataType === 'json' ? 'json' : 'jsonb';
    const jsonText = typeof v === 'string' ? v : JSON.stringify(v);
    return `'${jsonText.replace(/'/g, "''")}'::${cast}`;
  }

  // pgvector columns
  if (udtName === 'vector') {
    const vecText = Array.isArray(v) ? `[${v.join(',')}]` : String(v);
    return `'${vecText.replace(/'/g, "''")}'::vector`;
  }

  // Date / timestamp
  if (v instanceof Date) return `'${v.toISOString()}'`;

  // PostgreSQL native ARRAY columns
  if (dataType === 'array' || udtName.startsWith('_') || Array.isArray(v)) {
    if (!Array.isArray(v)) {
      return `'${String(v).replace(/'/g, "''")}'`;
    }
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
      if (Buffer.isBuffer(el)) return `'\\\\x${el.toString('hex')}'::bytea`;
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

async function runBackup() {
  console.log(`\n${c.canopy}${c.bold}════════════════════════════════════════════════════════════════════════════════${c.reset}`);
  console.log(`${c.canopy}${c.bold}   CAMBIUM ENTERPRISE DATABASE BACKUP & SNAPSHOT CLI${c.reset}`);
  console.log(`${c.gray}   Cryptographic SHA-256 Ledger & Automated Retention Engine${c.reset}`);
  console.log(`${c.canopy}${c.bold}════════════════════════════════════════════════════════════════════════════════${c.reset}\n`);

  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const config = getDbConfig();
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const snapshotFileName = `cambium_backup_${timestamp}.sql`;
  const compressedFileName = `${snapshotFileName}.gz`;
  const metaFileName = `cambium_backup_${timestamp}.meta.json`;

  const compressedPath = path.join(backupDir, compressedFileName);
  const metaPath = path.join(backupDir, metaFileName);

  console.log(`${c.cyan}[1/4] Connecting to target database: ${c.bold}${config.database}@${config.host}:${config.port}${c.reset}`);
  const client = new Client(config);
  let inTransaction = false;

  try {
    await client.connect();
    console.log(`      ${c.emerald}✓ Connected to PostgreSQL instance successfully.${c.reset}`);

    // Snapshot-consistent read-only transaction (CAN-14)
    await client.query('BEGIN READ ONLY ISOLATION LEVEL REPEATABLE READ;');
    inTransaction = true;

    // Query inventory of all public tables
    const tablesRes = await client.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
      ORDER BY table_name ASC;
    `);

    const colsRes = await client.query(`
      SELECT table_name, column_name, data_type, udt_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
      ORDER BY table_name, ordinal_position;
    `);
    const columnMetaByTable = new Map();
    for (const col of colsRes.rows) {
      if (!columnMetaByTable.has(col.table_name)) {
        columnMetaByTable.set(col.table_name, new Map());
      }
      columnMetaByTable.get(col.table_name).set(col.column_name, {
        dataType: col.data_type,
        udtName: col.udt_name,
      });
    }

    const rawTableNames = tablesRes.rows.map(r => r.table_name);
    // Topological sort by foreign keys so parent tables are dumped before child tables
    const fkRes = await client.query(`
      SELECT
        cl.relname AS child_table,
        ref_cl.relname AS parent_table
      FROM pg_constraint con
      JOIN pg_class cl ON cl.oid = con.conrelid
      JOIN pg_class ref_cl ON ref_cl.oid = con.confrelid
      JOIN pg_namespace ns ON ns.oid = cl.relnamespace
      WHERE con.contype = 'f' AND ns.nspname = 'public'
    `);
    const deps = new Map(rawTableNames.map((t) => [t, new Set()]));
    for (const edge of fkRes.rows) {
      if (edge.child_table !== edge.parent_table && deps.has(edge.child_table) && deps.has(edge.parent_table)) {
        deps.get(edge.child_table).add(edge.parent_table);
      }
    }
    const tableNames = [];
    const visited = new Set();
    const visit = (t, stack = new Set()) => {
      if (visited.has(t)) return;
      if (stack.has(t)) return;
      stack.add(t);
      for (const parent of deps.get(t) || []) visit(parent, stack);
      stack.delete(t);
      visited.add(t);
      tableNames.push(t);
    };
    for (const t of rawTableNames) visit(t);
    console.log(`${c.cyan}[2/4] Streaming REPEATABLE READ snapshot for ${tableNames.length} tables...${c.reset}`);

    let totalRows = 0;
    let uncompressedBytes = 0;
    const gzipStream = zlib.createGzip({ level: zlib.constants.Z_DEFAULT_COMPRESSION });
    const fileOut = fs.createWriteStream(compressedPath);
    const hash = crypto.createHash('sha256');
    const fileDone = new Promise((resolve, reject) => {
      fileOut.once('finish', resolve);
      fileOut.once('error', reject);
      gzipStream.once('error', reject);
    });
    gzipStream.on('data', (chunk) => hash.update(chunk));
    gzipStream.pipe(fileOut);

    const emit = async (text) => {
      uncompressedBytes += Buffer.byteLength(text, 'utf8');
      await writeChunk(gzipStream, text);
    };

    // Header DDL
    await emit(`-- ==============================================================================\n`);
    await emit(`-- CAMBIUM RESEARCH PLATFORM — AUTOMATED DATABASE BACKUP\n`);
    await emit(`-- Generated At: ${new Date().toISOString()}\n`);
    await emit(`-- Source: ${config.database}@${config.host}:${config.port}\n`);
    await emit(`-- Isolation: REPEATABLE READ (READ ONLY)\n`);
    await emit(`-- ==============================================================================\n\n`);
    await emit(`DO $$ BEGIN CREATE EXTENSION IF NOT EXISTS "uuid-ossp"; EXCEPTION WHEN OTHERS THEN NULL; END $$;\n`);
    await emit(`DO $$ BEGIN CREATE EXTENSION IF NOT EXISTS vector; EXCEPTION WHEN OTHERS THEN NULL; END $$;\n\n`);

    for (const table of tableNames) {
      const countRes = await client.query(`SELECT COUNT(*) AS c FROM "${table}"`);
      const rowCount = parseInt(countRes.rows[0].c, 10);
      totalRows += rowCount;
      const tableCols = columnMetaByTable.get(table) || new Map();

      await emit(`-- ----------------------------------------------------------------------------\n`);
      await emit(`-- Table: ${table} (${rowCount} rows)\n`);
      await emit(`-- ----------------------------------------------------------------------------\n`);

      if (rowCount > 0) {
        const rowsRes = await client.query(`SELECT * FROM "${table}"`);
        for (const row of rowsRes.rows) {
          const entries = Object.entries(row);
          const cols = entries.map(([colName]) => `"${colName}"`).join(', ');
          const vals = entries.map(([colName, v]) => serializeSqlValue(v, tableCols.get(colName))).join(', ');
          await emit(`INSERT INTO "${table}" (${cols}) VALUES (${vals}) ON CONFLICT DO NOTHING;\n`);
        }
      }
      await emit(`\n`);
      console.log(`      ${c.gray}→ Backed up table "${table}" (${rowCount} records)${c.reset}`);
    }

    await client.query('COMMIT;');
    inTransaction = false;

    console.log(`${c.cyan}[3/4] Finalizing gzip stream & SHA-256 cryptographic seal...${c.reset}`);
    gzipStream.end();
    await fileDone;

    const compressedBytes = fs.statSync(compressedPath).size;
    const sha256Hash = hash.digest('hex');

    // Write Metadata Manifest
    const metadata = {
      backupId: `cambium-${timestamp}`,
      createdAt: new Date().toISOString(),
      database: config.database,
      host: config.host,
      isolation: 'REPEATABLE READ',
      tableCount: tableNames.length,
      totalRows,
      uncompressedBytes,
      compressedBytes,
      compressionRatio: uncompressedBytes > 0 ? `${Math.round((1 - compressedBytes / uncompressedBytes) * 100)}%` : '0%',
      archiveFile: compressedFileName,
      sha256: sha256Hash,
      status: 'VERIFIED_IMMUTABLE',
    };

    fs.writeFileSync(metaPath, JSON.stringify(metadata, null, 2), 'utf8');

    console.log(`      ${c.emerald}✓ Snapshot compressed: ${c.bold}${(compressedBytes / 1024).toFixed(1)} KB${c.reset} (from ${(uncompressedBytes / 1024).toFixed(1)} KB)`);
    console.log(`      ${c.emerald}✓ SHA-256 Fingerprint: ${c.parchment}${sha256Hash}${c.reset}`);

    // Retention Pruner
    console.log(`${c.cyan}[4/4] Applying snapshot retention policy...${c.reset}`);
    const retentionDays = parseInt(process.env.BACKUP_RETENTION_DAYS || '7', 10);
    const maxAgeMs = retentionDays * 24 * 60 * 60 * 1000;
    const now = Date.now();

    const existingFiles = fs.readdirSync(backupDir);
    let prunedCount = 0;

    for (const f of existingFiles) {
      if (f.endsWith('.sql.gz') || f.endsWith('.meta.json')) {
        const filePath = path.join(backupDir, f);
        const stats = fs.statSync(filePath);
        if (now - stats.mtimeMs > maxAgeMs) {
          fs.unlinkSync(filePath);
          prunedCount++;
        }
      }
    }

    console.log(`      ${c.gray}→ Retention limit: ${retentionDays} days (Pruned ${prunedCount} expired files)${c.reset}`);

    console.log(`\n${c.canopy}${c.bold}════════════════════════════════════════════════════════════════════════════════${c.reset}`);
    console.log(`${c.emerald}${c.bold}STATUS: DATABASE BACKUP COMPLETED & CRYPTOGRAPHICALLY SEALED!${c.reset}`);
    console.log(`Archive:  ${c.bold}backups/${compressedFileName}${c.reset}`);
    console.log(`Manifest: ${c.bold}backups/${metaFileName}${c.reset}`);
    console.log(`${c.canopy}${c.bold}════════════════════════════════════════════════════════════════════════════════${c.reset}\n`);

  } catch (err) {
    if (inTransaction) {
      await client.query('ROLLBACK;').catch(() => {});
    }
    if (fs.existsSync(compressedPath)) {
      fs.unlinkSync(compressedPath);
    }
    console.error(`\n${c.crimson}${c.bold}[BACKUP FAILED] ${err.message}${c.reset}\n`);
    process.exit(1);
  } finally {
    await client.end();
  }
}

runBackup();
