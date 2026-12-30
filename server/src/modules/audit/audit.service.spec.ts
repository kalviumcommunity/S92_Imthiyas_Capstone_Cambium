import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuditService } from './audit.service';
import {
  AUDIT_GENESIS_HASH,
  AUDIT_HASH_VERSION_V2,
  computeAuditHashV2,
} from './audit-hash.util';
import { createHash } from 'crypto';

function makeValidChain() {
  const ts1 = new Date('2026-01-01T00:00:00.000Z');
  const payload1 = { method: 'POST', path: '/api/v1/projects' };
  const hash1 = computeAuditHashV2({
    previousHash: AUDIT_GENESIS_HASH,
    timestampIso: ts1.toISOString(),
    action: 'CREATE',
    entityName: 'projects',
    entityId: 'ws-001',
    userId: 'user-a',
    organizationId: 'org-a',
    payload: payload1,
  });

  const ts2 = new Date('2026-01-01T01:00:00.000Z');
  const payload2 = { method: 'PATCH', path: '/api/v1/grants/gr-002' };
  const hash2 = computeAuditHashV2({
    previousHash: hash1,
    timestampIso: ts2.toISOString(),
    action: 'UPDATE',
    entityName: 'grants',
    entityId: 'gr-002',
    userId: 'user-b',
    organizationId: 'org-b',
    payload: payload2,
  });

  return [
    {
      id: 'test-evt-1',
      chainSeq: '1',
      entityName: 'projects',
      entityId: 'ws-001',
      action: 'CREATE',
      userId: 'user-a',
      organizationId: 'org-a',
      hashVersion: AUDIT_HASH_VERSION_V2,
      payload: payload1,
      previousHash: AUDIT_GENESIS_HASH,
      currentHash: hash1,
      createdAt: ts1,
    },
    {
      id: 'test-evt-2',
      chainSeq: '2',
      entityName: 'grants',
      entityId: 'gr-002',
      action: 'UPDATE',
      userId: 'user-b',
      organizationId: 'org-b',
      hashVersion: AUDIT_HASH_VERSION_V2,
      payload: payload2,
      previousHash: hash1,
      currentHash: hash2,
      createdAt: ts2,
    },
  ];
}

function buildMockDataSource(records = makeValidChain()) {
  let actionFilter: string | undefined;
  const qb: any = {
    leftJoin: vi.fn().mockReturnThis(),
    andWhere: vi.fn((clause: string, params: any) => {
      if (clause.includes('action') && params?.action) {
        actionFilter = params.action;
      }
      return qb;
    }),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    addOrderBy: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    take: vi.fn().mockReturnThis(),
    getMany: vi.fn(async () => records),
    getManyAndCount: vi.fn(async () => {
      const filtered = actionFilter ? records.filter((r) => r.action === actionFilter) : records;
      actionFilter = undefined;
      return [filtered, filtered.length];
    }),
  };

  return {
    isInitialized: true,
    getRepository: vi.fn(() => ({
      createQueryBuilder: vi.fn(() => {
        let called = false;
        return {
          ...qb,
          getMany: vi.fn(async () => {
            if (called) return [];
            called = true;
            return records;
          }),
        };
      }),
      find: vi.fn(async () => records),
    })),
  } as any;
}

describe('AuditService & Cryptographic Hash Chain Engine', () => {
  let service: AuditService;

  beforeEach(() => {
    service = new AuditService(buildMockDataSource());
  });

  it('returns empty logs and VERIFICATION_ERROR when no data source is initialized', async () => {
    const emptyService = new AuditService();
    const res = await emptyService.getAuditLogs({ limit: 10 });
    expect(res.logs).toEqual([]);
    expect(res.total).toBe(0);

    const report = await emptyService.verifyLedgerIntegrity();
    expect(report.status).toBe('VERIFICATION_ERROR');
    expect(report.completed).toBe(false);
    expect(report.failureCategory).toBe('DATABASE_ERROR');
    expect(report.totalBlocksVerified).toBe(0);
  });

  it('should retrieve audit logs and return total count', async () => {
    const res = await service.getAuditLogs({ limit: 10 });
    expect(res).toBeDefined();
    expect(res.logs.length).toBeGreaterThan(0);
    expect(res.total).toBeGreaterThanOrEqual(res.logs.length);
    expect(res.logs[0]).toHaveProperty('currentHash');
    expect(res.logs[0]).toHaveProperty('previousHash');
  });

  it('should filter audit logs by action', async () => {
    const res = await service.getAuditLogs({ action: 'CREATE' });
    expect(res.logs.length).toBe(1);
    expect(res.logs.every((l) => l.action === 'CREATE')).toBe(true);
  });

  it('should cryptographically verify v2 payload hashes and SHA-256 chain from genesis to head', async () => {
    const report = await service.verifyLedgerIntegrity();
    expect(report.status).toBe('INTACT');
    expect(report.completed).toBe(true);
    expect(report.totalBlocksVerified).toBe(2);
    expect(report.v2PayloadVerifiedCount).toBe(2);
    expect(report.legacyUnverifiableCount).toBe(0);
    expect(report.genesisHash).toBe(AUDIT_GENESIS_HASH);
    expect(report.tamperedIndex).toBeNull();
    expect(report.failureCategory).toBeNull();
    expect(report.merkleRoot).toHaveLength(64);
  });

  it('should export a verifiable signed JSON audit log proof', async () => {
    const proof = await service.exportSignedProof({ id: 'admin-1', role: 'SuperAdmin' } as any);
    expect(proof.ledgerId).toContain('CAMBIUM-AUDIT-');
    expect(proof.issuer).toBe('Cambium Research Platform');
    expect(proof.complianceCert).toContain('Self-attestation export');
    expect(proof.proofScope).toBe('platform_full_chain');
    expect(proof.verificationStatus).toBe('INTACT');
    expect(proof.completed).toBe(true);
    expect(proof.verifiedBlockCount).toBe(2);
    expect(proof.signature).toHaveLength(64);
    expect(proof.records.length).toBeGreaterThan(0);

    const expectedSig = createHash('sha256')
      .update(
        JSON.stringify({
          ledgerId: proof.ledgerId,
          issuer: proof.issuer,
          issuedAt: proof.issuedAt,
          complianceCert: proof.complianceCert,
          proofScope: proof.proofScope,
          verificationStatus: proof.verificationStatus,
          completed: proof.completed,
          verifiedBlockCount: proof.verifiedBlockCount,
          totalExportedRecords: proof.totalExportedRecords,
          signatureAlgorithm: proof.signatureAlgorithm,
          merkleRoot: proof.merkleRoot,
          totalEvents: proof.totalEvents,
          records: proof.records,
        }),
      )
      .digest('hex');

    expect(proof.signature).toBe(expectedSig);
  });
});
