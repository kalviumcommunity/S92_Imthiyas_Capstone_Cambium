import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuditService } from './audit.service';
import { createHash } from 'crypto';

const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

const SYNTHETIC_RECORDS = [
  {
    id: 'test-evt-1',
    entityName: 'workspace',
    entityId: 'ws-001',
    action: 'CREATE',
    userId: 'user-a',
    payload: { method: 'POST', path: '/api/v1/projects' },
    previousHash: GENESIS_HASH,
    currentHash: 'a'.repeat(64),
    createdAt: new Date('2026-01-01T00:00:00Z'),
  },
  {
    id: 'test-evt-2',
    entityName: 'grant',
    entityId: 'gr-002',
    action: 'UPDATE',
    userId: 'user-b',
    payload: { method: 'PATCH', path: '/api/v1/grants/gr-002' },
    previousHash: 'a'.repeat(64),
    currentHash: 'b'.repeat(64),
    createdAt: new Date('2026-01-01T01:00:00Z'),
  },
];

function buildMockDataSource(records = SYNTHETIC_RECORDS) {
  let actionFilter: string | undefined;
  const qb: any = {
    andWhere: vi.fn((clause: string, params: any) => {
      if (clause.includes('action') && params?.action) {
        actionFilter = params.action;
      }
      return qb;
    }),
    orderBy: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    take: vi.fn().mockReturnThis(),
    getManyAndCount: vi.fn(async () => {
      const filtered = actionFilter ? records.filter((r) => r.action === actionFilter) : records;
      actionFilter = undefined;
      return [filtered, filtered.length];
    }),
  };

  return {
    isInitialized: true,
    getRepository: vi.fn(() => ({
      createQueryBuilder: vi.fn(() => qb),
      find: vi.fn(async () => records),
    })),
  } as any;
}

describe('AuditService & Cryptographic Hash Chain Engine', () => {
  let service: AuditService;

  beforeEach(() => {
    service = new AuditService(buildMockDataSource());
  });

  it('returns empty logs and NO_RECORDS when no data source or rows are available', async () => {
    const emptyService = new AuditService();
    const res = await emptyService.getAuditLogs({ limit: 10 });
    expect(res.logs).toEqual([]);
    expect(res.total).toBe(0);

    const report = await emptyService.verifyLedgerIntegrity();
    expect(report.status).toBe('NO_RECORDS');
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

  it('should cryptographically verify the SHA-256 ledger integrity from genesis to head', async () => {
    const report = await service.verifyLedgerIntegrity();
    expect(report.status).toBe('INTACT');
    expect(report.totalBlocksVerified).toBe(2);
    expect(report.genesisHash).toBe(GENESIS_HASH);
    expect(report.tamperedIndex).toBeNull();
    expect(report.merkleRoot).toHaveLength(64);
  });

  it('should export a verifiable signed JSON audit log proof', async () => {
    const proof = await service.exportSignedProof();
    expect(proof.ledgerId).toContain('CAMBIUM-AUDIT-');
    expect(proof.issuer).toBe('Cambium Research Platform');
    expect(proof.complianceCert).toContain('Self-attestation export');
    expect(proof.signature).toHaveLength(64);
    expect(proof.records.length).toBeGreaterThan(0);

    // Verify self-consistency of signature
    const expectedSig = createHash('sha256')
      .update(
        JSON.stringify({
          ledgerId: proof.ledgerId,
          issuer: proof.issuer,
          issuedAt: proof.issuedAt,
          complianceCert: proof.complianceCert,
          merkleRoot: proof.merkleRoot,
          totalEvents: proof.totalEvents,
          records: proof.records,
        }),
      )
      .digest('hex');

    expect(proof.signature).toBe(expectedSig);
  });
});

