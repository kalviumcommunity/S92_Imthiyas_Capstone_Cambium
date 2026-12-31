import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ForbiddenException } from '@nestjs/common';
import { LocalDiskStorageProvider } from './storage/local-disk-storage.provider';
import { S3CompatibleStorageProvider } from './storage/s3-compatible-storage.provider';
import { assertSafeStorageKey } from './storage/artifact-storage.provider';
import { UploadService } from './upload.service';
import { UploadController } from './upload.controller';
import { PrivacyService } from '../privacy/privacy.service';

describe('Remediation 007 — Storage Durability, Atomicity & Consistency', () => {
  let tmpDir: string;
  const originalFetch = global.fetch;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cambium-slice7-'));
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('rejects path traversal and null bytes in storage keys', () => {
    expect(() => assertSafeStorageKey('../secret.pdf')).toThrow();
    expect(() => assertSafeStorageKey('/etc/passwd')).toThrow();
    expect(() => assertSafeStorageKey('dir\\file.pdf')).toThrow();
    expect(() => assertSafeStorageKey('bad\0key.pdf')).toThrow();
    expect(assertSafeStorageKey('uuid-clean_paper.pdf')).toBe('uuid-clean_paper.pdf');
  });

  it('LocalDiskStorageProvider writes atomically (no leftover .tmp files) and reports durability honestly', async () => {
    const provider = new LocalDiskStorageProvider(tmpDir);
    const data = Buffer.from('%PDF-1.4\nhello world');
    const res = await provider.putObject('doc-1.pdf', data, 'application/pdf');
    expect(res.backend).toBe('local');
    expect(await provider.exists('doc-1.pdf')).toBe(true);
    expect(await provider.listKeys()).toEqual(['doc-1.pdf']);

    const prev = process.env.UPLOAD_STORAGE_PERSISTENT;
    delete process.env.UPLOAD_STORAGE_PERSISTENT;
    expect(provider.describe().durable).toBe(false);
    process.env.UPLOAD_STORAGE_PERSISTENT = 'true';
    expect(provider.describe().durable).toBe(true);
    if (prev === undefined) delete process.env.UPLOAD_STORAGE_PERSISTENT;
    else process.env.UPLOAD_STORAGE_PERSISTENT = prev;
  });

  it('saveArtifact rolls back stored object if DB metadata insert fails (zero orphan files)', async () => {
    const provider = new LocalDiskStorageProvider(tmpDir);
    const failingRepo: any = {
      create: vi.fn((x: any) => x),
      save: vi.fn().mockRejectedValue(new Error('DB connection lost')),
    };
    const svc = new UploadService(failingRepo, undefined, undefined, undefined, provider);
    const pdf = Buffer.from('%PDF-1.4\ntest rollback payload');

    await expect(
      svc.saveArtifact(
        { originalname: 'rollback.pdf', buffer: pdf, size: pdf.length, mimetype: 'application/pdf' },
        '11111111-1111-4111-8111-111111111111',
      ),
    ).rejects.toThrow('DB connection lost');

    expect(await provider.listKeys()).toEqual([]);
  });

  it('deleteArtifact marks PENDING_DELETE before deleting stored object so DB error preserves file', async () => {
    const provider = new LocalDiskStorageProvider(tmpDir);
    const pdf = Buffer.from('%PDF-1.4\npreserve me on DB error');
    await provider.putObject('art-1-keep.pdf', pdf, 'application/pdf');

    const repo: any = {
      findOne: vi.fn().mockResolvedValue({
        id: 'art-1',
        originalName: 'keep.pdf',
        sanitizedName: 'keep.pdf',
        storedFileName: 'art-1-keep.pdf',
        storageKey: 'art-1-keep.pdf',
        storageBackend: 'local',
        storageState: 'COMMITTED',
        mimeType: 'application/pdf',
        sizeBytes: pdf.length,
        sha256Hash: 'abc',
        uploaderId: 'owner-1',
        filePath: path.join(tmpDir, 'art-1-keep.pdf'),
      }),
      update: vi.fn().mockRejectedValue(new Error('DB write unavailable')),
      delete: vi.fn(),
    };
    const svc = new UploadService(repo, undefined, undefined, undefined, provider);

    await expect(svc.deleteArtifact('art-1', 'owner-1', false)).rejects.toThrow('DB write unavailable');
    expect(await provider.exists('art-1-keep.pdf')).toBe(true);
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('reconcileStorage detects missing objects, storage orphans, and SHA-256 bit-rot without deleting anything', async () => {
    const provider = new LocalDiskStorageProvider(tmpDir);
    const good = Buffer.from('%PDF-1.4\ngood artifact');
    const tampered = Buffer.from('%PDF-1.4\ncorrupted bytes');
    await provider.putObject('a1-good.pdf', good, 'application/pdf');
    await provider.putObject('a2-bad.pdf', tampered, 'application/pdf');
    await provider.putObject('orphan-file.pdf', Buffer.from('%PDF-1.4\norphan'), 'application/pdf');

    const svcForHash = new UploadService(undefined, undefined, undefined, undefined, provider);
    const repo: any = {
      find: vi.fn().mockResolvedValue([
        {
          id: 'a1',
          storedFileName: 'a1-good.pdf',
          storageKey: 'a1-good.pdf',
          storageState: 'COMMITTED',
          sha256Hash: svcForHash.calculateHash(good),
          uploaderId: 'u1',
          filePath: path.join(tmpDir, 'a1-good.pdf'),
        },
        {
          id: 'a2',
          storedFileName: 'a2-bad.pdf',
          storageKey: 'a2-bad.pdf',
          storageState: 'COMMITTED',
          sha256Hash: '0'.repeat(64),
          uploaderId: 'u1',
          filePath: path.join(tmpDir, 'a2-bad.pdf'),
        },
        {
          id: 'a3-missing',
          storedFileName: 'a3-gone.pdf',
          storageKey: 'a3-gone.pdf',
          storageState: 'COMMITTED',
          sha256Hash: '1'.repeat(64),
          uploaderId: 'u1',
          filePath: path.join(tmpDir, 'a3-gone.pdf'),
        },
      ]),
    };

    const svc = new UploadService(repo, undefined, undefined, undefined, provider);
    const report = await svc.reconcileStorage({ verifyHashes: true });
    expect(report.dbRowsMissingObject.map((r) => r.id)).toEqual(['a3-missing']);
    expect(report.storageOrphansWithoutDbRow).toEqual(['orphan-file.pdf']);
    expect(report.hashMismatches.map((r) => r.id)).toEqual(['a2']);
    // Non-destructive: orphan still present
    expect(await provider.exists('orphan-file.pdf')).toBe(true);
  });

  it('S3CompatibleStorageProvider fails closed on missing credentials, signs path-prefixed Supabase endpoints, blocks metadata SSRF, and paginates ListObjectsV2', async () => {
    expect(
      () => new S3CompatibleStorageProvider({ endpoint: '', bucket: '', accessKeyId: '', secretAccessKey: '' }),
    ).toThrow();
    expect(
      () =>
        new S3CompatibleStorageProvider({
          endpoint: 'http://169.254.169.254',
          bucket: 'b',
          region: 'auto',
          accessKeyId: 'a',
          secretAccessKey: 's',
        }),
    ).toThrow(/SSRF/);

    const s3 = new S3CompatibleStorageProvider({
      endpoint: 'https://proj.supabase.co/storage/v1/s3',
      bucket: 'cambium-test',
      region: 'us-east-1',
      accessKeyId: 'AKIAEXAMPLE',
      secretAccessKey: 'SECRETEXAMPLE',
    });

    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, status: 200 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () =>
          `<ListBucketResult><IsTruncated>true</IsTruncated><NextContinuationToken>tok-2</NextContinuationToken><Contents><Key>k1.pdf</Key></Contents></ListBucketResult>`,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () =>
          `<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>k2.pdf</Key></Contents></ListBucketResult>`,
      });
    global.fetch = fetchSpy as any;

    const put = await s3.putObject('u1/test.pdf', Buffer.from('%PDF-1.4\nhello'), 'application/pdf');
    expect(put.backend).toBe('s3_compatible');
    expect(s3.describe().durable).toBe(true);

    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://proj.supabase.co/storage/v1/s3/cambium-test/u1/test.pdf');
    expect(init.headers.Authorization).toContain('AWS4-HMAC-SHA256');
    expect(init.headers['x-amz-content-sha256']).toMatch(/^[a-f0-9]{64}$/);

    const keys = await s3.listKeys();
    expect(keys).toEqual(['k1.pdf', 'k2.pdf']);
    expect(fetchSpy.mock.calls[2][0]).toContain('continuation-token=tok-2');
  });

  it('GDPR erasure captures deleted refs inside tx via DELETE ... RETURNING, skips unlink on rollback, and surfaces failedIds post-commit', async () => {
    const deleteStoredObjectsForRefs = vi.fn().mockResolvedValue({
      deletedCount: 0,
      deletedIds: [],
      failedIds: ['art-1'],
    });
    const uploadSvc: any = {
      listOwnedArtifactRefs: vi.fn().mockResolvedValue([]),
      deleteStoredObjectsForRefs,
      deleteArtifactsByOwner: vi.fn(),
    };

    const requestRepo: any = {
      create: vi.fn((x: any) => x),
      save: vi.fn(async (x: any) => ({ id: 'req-1', ...x })),
    };

    const failingDataSource: any = {
      isInitialized: true,
      transaction: vi.fn().mockRejectedValue(new Error('TX rollback simulated')),
    };

    const privacy = new PrivacyService(
      {} as any,
      {} as any,
      requestRepo,
      undefined,
      undefined,
      undefined,
      undefined,
      uploadSvc,
      undefined,
      undefined,
      failingDataSource,
    );

    await expect(
      privacy.executeAccountErasure('user-1', 'DELETE', 'test rollback'),
    ).rejects.toThrow('TX rollback simulated');

    expect(deleteStoredObjectsForRefs).not.toHaveBeenCalled();
    expect(uploadSvc.deleteArtifactsByOwner).not.toHaveBeenCalled();

    // Simulate successful tx returning deleted artifact ref via DELETE ... RETURNING
    const manager = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('to_regclass')) return [{ reg: 'ok' }];
        if (sql.includes('DELETE FROM upload_artifacts')) {
          return [[{ id: 'art-1', storage_key: 'art-1-doc.pdf' }], 1];
        }
        return [];
      }),
      getRepository: vi.fn(() => ({
        delete: vi.fn().mockResolvedValue({}),
        findOne: vi.fn().mockResolvedValue(null),
      })),
    };
    const okDataSource: any = {
      isInitialized: true,
      transaction: vi.fn(async (fn: any) => fn(manager)),
    };
    const privacyOk = new PrivacyService(
      {} as any,
      {} as any,
      requestRepo,
      undefined,
      undefined,
      undefined,
      undefined,
      uploadSvc,
      undefined,
      undefined,
      okDataSource,
    );
    const out = await privacyOk.executeAccountErasure('user-1', 'DELETE', 'confirmed');
    expect(deleteStoredObjectsForRefs).toHaveBeenCalledWith([
      { id: 'art-1', storageKey: 'art-1-doc.pdf' },
    ]);
    expect(out.success).toBe(false);
    expect(out.failedArtifactCleanupIds).toEqual(['art-1']);
    expect(out.retentionExceptionReason).toBeDefined();
  });

  it('UploadController storage-status endpoint is SuperAdmin-only', () => {
    const controller = new UploadController(
      new UploadService(undefined, undefined, undefined, undefined, new LocalDiskStorageProvider(tmpDir)),
      {} as any,
    );
    expect(() =>
      controller.getStorageStatus({ id: 'u1', role: 'Researcher' } as any),
    ).toThrow(ForbiddenException);
    const status = controller.getStorageStatus({ id: 'admin', role: 'SuperAdmin' } as any);
    expect(status.success).toBe(true);
    expect(status.data.backend).toBe('local');
  });
});
