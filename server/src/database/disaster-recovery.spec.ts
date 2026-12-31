import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as zlib from 'node:zlib';

describe('Disaster Recovery & Backup Integrity Verification (OPS-06 / Remediation 007)', () => {
  let tmpBackupDir: string;

  beforeEach(() => {
    tmpBackupDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cambium-dr-'));
  });

  afterEach(() => {
    fs.rmSync(tmpBackupDir, { recursive: true, force: true });
  });

  it('db-tls helper enforces TLS on remote prod hosts, fails closed on missing CA, and detects same PG target across aliases', async () => {
    const mod = await import('../../../scripts/lib/db-tls.mjs');
    expect(mod.resolveScriptPgSsl({ DB_SSL: 'true' }, 'db.example.com')).toEqual({
      rejectUnauthorized: true,
    });
    // Production MUST ignore DB_SSL_REJECT_UNAUTHORIZED=false AND DB_SSL=false on remote hosts
    expect(
      mod.resolveScriptPgSsl(
        { NODE_ENV: 'production', DB_SSL: 'true', DB_SSL_REJECT_UNAUTHORIZED: 'false' },
        'db.example.com',
      ),
    ).toEqual({ rejectUnauthorized: true });
    expect(
      mod.resolveScriptPgSsl({ NODE_ENV: 'production', DB_SSL: 'false' }, 'db.example.com'),
    ).toEqual({ rejectUnauthorized: true });
    expect(() =>
      mod.resolveScriptPgSsl(
        { DB_SSL: 'true', DB_SSL_CA_PATH: path.join(tmpBackupDir, 'missing-ca.pem') },
        'db.example.com',
      ),
    ).toThrow(/does not exist/);
    // Explicit false allowed only outside production
    expect(
      mod.resolveScriptPgSsl(
        { NODE_ENV: 'development', DB_SSL: 'true', DB_SSL_REJECT_UNAUTHORIZED: 'false' },
        'localhost',
      ),
    ).toEqual({ rejectUnauthorized: false });

    // samePgTarget catches query params, scheme aliases, omitted port, and loopback aliases
    expect(
      mod.samePgTarget(
        'postgres://u:p@127.0.0.1/cambium?sslmode=require',
        'postgresql://u:p@localhost:5432/cambium?application_name=drill',
        { NODE_ENV: 'test' },
      ),
    ).toBe(true);
    expect(
      mod.samePgTarget(
        'postgresql://u:p@localhost:5432/cambium',
        'postgresql://u:p@localhost:5432/cambium_restore_test',
        { NODE_ENV: 'test' },
      ),
    ).toBe(false);
  });

  it('backup-db serializeSqlValue emits single-backslash hex bytea literals for standard_conforming_strings', async () => {
    const mod = await import('../../../scripts/backup-db.mjs');
    const sql = mod.serializeSqlValue(Buffer.from([0xde, 0xad, 0xbe, 0xef]), { udtName: 'bytea' });
    expect(sql).toBe("'\\xdeadbeef'::bytea");
  });

  it('resolveSafeArchivePath blocks traversal and timingSafeHexEqual rejects mismatched digests', async () => {
    const mod = await import('../../../scripts/lib/db-tls.mjs');
    expect(() => mod.resolveSafeArchivePath(tmpBackupDir, '../outside.dump')).toThrow();
    expect(() => mod.resolveSafeArchivePath(tmpBackupDir, '/etc/passwd')).toThrow();
    expect(mod.resolveSafeArchivePath(tmpBackupDir, 'valid.sql.gz')).toBe(
      path.join(tmpBackupDir, 'valid.sql.gz'),
    );

    const h1 = crypto.createHash('sha256').update('archive').digest('hex');
    const h2 = crypto.createHash('sha256').update('tampered').digest('hex');
    expect(mod.timingSafeHexEqual(h1, h1)).toBe(true);
    expect(mod.timingSafeHexEqual(h1, h2)).toBe(false);
    expect(mod.timingSafeHexEqual('bad-hex', h1)).toBe(false);
  });

  it('selectBackupsToPrune enforces minimum retention floor even for expired archives', async () => {
    const mod = await import('../../../scripts/lib/db-tls.mjs');
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const entries = [
      { name: 'b1', mtimeMs: now - 10 * day },
      { name: 'b2', mtimeMs: now - 11 * day },
      { name: 'b3', mtimeMs: now - 12 * day },
      { name: 'b4', mtimeMs: now - 13 * day },
    ];
    const pruned = mod.selectBackupsToPrune(entries, 7, 2, now);
    expect(pruned.map((p: any) => p.name)).toEqual(['b3', 'b4']);
  });

  it('restore-db rejects tampered archives and missing manifests', async () => {
    const restoreMod = await import('../../../scripts/restore-db.mjs');
    const sqlGz = zlib.gzipSync(Buffer.from('SELECT 1;\n'));
    const archivePath = path.join(tmpBackupDir, 'test_backup.sql.gz');
    const metaPath = path.join(tmpBackupDir, 'test_backup.meta.json');
    fs.writeFileSync(archivePath, sqlGz);

    // Missing manifest must fail unless --allow-unverified
    await expect(
      restoreMod.runRestore({
        argv: [`--archive=${archivePath}`, '--allow-absolute', '--verify-only'],
        env: { NODE_ENV: 'test' },
      }),
    ).rejects.toThrow(/Missing manifest/);

    // Tampered checksum must fail
    fs.writeFileSync(metaPath, JSON.stringify({ sha256: '0'.repeat(64) }));
    await expect(
      restoreMod.runRestore({
        argv: [`--archive=${archivePath}`, '--allow-absolute', '--verify-only'],
        env: { NODE_ENV: 'test' },
      }),
    ).rejects.toThrow(/SHA-256 mismatch/);

    // Valid manifest succeeds in verify-only mode without touching DB
    const realHash = crypto.createHash('sha256').update(sqlGz).digest('hex');
    fs.writeFileSync(metaPath, JSON.stringify({ sha256: realHash }));
    const ok = await restoreMod.runRestore({
      argv: [`--archive=${archivePath}`, '--allow-absolute', '--verify-only'],
      env: { NODE_ENV: 'test' },
    });
    expect(ok.lifecycleState).toBe('VERIFIED');
    expect(ok.verifyOnly).toBe(true);
  });

  it('restore-db requires --confirm-target for non-localhost or production targets', async () => {
    const restoreMod = await import('../../../scripts/restore-db.mjs');
    const sqlGz = zlib.gzipSync(Buffer.from('SELECT 1;\n'));
    const archivePath = path.join(tmpBackupDir, 'prod_guard.sql.gz');
    const metaPath = path.join(tmpBackupDir, 'prod_guard.meta.json');
    fs.writeFileSync(archivePath, sqlGz);
    fs.writeFileSync(
      metaPath,
      JSON.stringify({ sha256: crypto.createHash('sha256').update(sqlGz).digest('hex') }),
    );

    await expect(
      restoreMod.runRestore({
        argv: [`--archive=${archivePath}`, '--allow-absolute'],
        env: {
          NODE_ENV: 'production',
          DATABASE_URL: 'postgresql://user:pass@remote-db.example.com:5432/cambium',
        },
      }),
    ).rejects.toThrow(/--confirm-target=cambium/);
  });

  it('scripts directory contains zero rejectUnauthorized: false literals', () => {
    const repoRoot = path.resolve(__dirname, '../../..');
    for (const rel of [
      'scripts/backup-db.mjs',
      'scripts/restore-db.mjs',
      'scripts/verify-db.mjs',
      'scripts/verify-backup-restore-drill.mjs',
    ]) {
      const src = fs.readFileSync(path.resolve(repoRoot, rel), 'utf8');
      expect(src).not.toContain('rejectUnauthorized: false');
    }
  });
});
