import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { createHash } from 'crypto';
import { ForbiddenException } from '@nestjs/common';
import { AuditService } from './audit.service';
import {
  AUDIT_GENESIS_HASH,
  AUDIT_HASH_VERSION_V2,
  canonicalizeJson,
  computeAuditHashV2,
  extractAuditEntityName,
} from './audit-hash.util';
import { UserRole } from '../users/entities/user.entity';

function buildV2Chain(count: number, startMs = Date.parse('2026-01-01T00:00:00.000Z')) {
  const rows: any[] = [];
  let prev = AUDIT_GENESIS_HASH;
  for (let i = 0; i < count; i++) {
    const createdAt = new Date(startMs + i * 1000);
    const id = `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
    const payload = {
      path: `/api/v1/projects/${i}`,
      nested: { b: i, a: `unicode-Ω-${i}` },
      tags: ['alpha', 'beta'],
      nullable: null,
    };
    const currentHash = computeAuditHashV2({
      previousHash: prev,
      timestampIso: createdAt.toISOString(),
      action: i % 2 === 0 ? 'CREATE' : 'UPDATE',
      entityName: 'projects',
      entityId: `proj-${i}`,
      userId: 'user-1',
      organizationId: 'org-1',
      payload,
    });
    rows.push({
      id,
      chainSeq: String(i + 1),
      entityName: 'projects',
      entityId: `proj-${i}`,
      action: i % 2 === 0 ? 'CREATE' : 'UPDATE',
      userId: 'user-1',
      organizationId: 'org-1',
      hashVersion: AUDIT_HASH_VERSION_V2,
      payload,
      previousHash: prev,
      currentHash,
      createdAt,
    });
    prev = currentHash;
  }
  return rows;
}

function makeKeysetDataSource(rows: any[], options?: { failOnBatch?: number }) {
  let batchCall = 0;
  return {
    isInitialized: true,
    getRepository: vi.fn(() => ({
      createQueryBuilder: vi.fn(() => {
        let cursorSeq: bigint | null = null;
        let takeCount = 500;
        const qb: any = {
          orderBy: vi.fn().mockReturnThis(),
          addOrderBy: vi.fn().mockReturnThis(),
          take: vi.fn((n: number) => {
            takeCount = n;
            return qb;
          }),
          where: vi.fn((_sql: string, params: any) => {
            cursorSeq = params.cursorSeq != null ? BigInt(params.cursorSeq) : null;
            return qb;
          }),
          getMany: vi.fn(async () => {
            batchCall++;
            if (options?.failOnBatch && batchCall === options.failOnBatch) {
              throw new Error('simulated database connection lost');
            }
            const sorted = [...rows].sort((a, b) => {
              const sa = BigInt(a.chainSeq ?? 0);
              const sb = BigInt(b.chainSeq ?? 0);
              return sa < sb ? -1 : sa > sb ? 1 : 0;
            });
            const filtered =
              cursorSeq !== null
                ? sorted.filter((r) => BigInt(r.chainSeq ?? 0) > cursorSeq!)
                : sorted;
            return filtered.slice(0, takeCount);
          }),
        };
        return qb;
      }),
    })),
  } as any;
}

const SUPER_ADMIN = { id: 'admin-1', role: UserRole.SUPER_ADMIN } as any;
const ORG_ADMIN = { id: 'org-admin-1', role: UserRole.COMPLIANCE_OFFICER, organizationId: 'org-1' } as any;

describe('Remediation 005 — Audit Ledger Integrity & Tamper-Evident Verification (RSK-11)', () => {
  describe('Canonical serialization & entity name extraction', () => {
    it('serializes objects deterministically regardless of key order, preserving array order, dates, nulls, and Unicode', () => {
      const a = canonicalizeJson({
        z: 1,
        a: { d: new Date('2026-01-01T00:00:00Z'), c: undefined, b: [2, 1, undefined], e: 'Ω' },
        inf: Infinity,
      });
      const b = canonicalizeJson({
        inf: null,
        a: { b: [2, 1, null], e: 'Ω', d: '2026-01-01T00:00:00.000Z' },
        z: 1,
      });
      expect(a).toBe(b);
      expect(canonicalizeJson([1, 2])).not.toBe(canonicalizeJson([2, 1]));
    });

    it('extracts resource entityName after stripping /api/v1/ prefix and prevents newline delimiter collisions', () => {
      expect(extractAuditEntityName('/api/v1/projects/123?tab=overview')).toBe('projects');
      expect(extractAuditEntityName('/api/opportunities')).toBe('opportunities');
      expect(extractAuditEntityName('/grants/456')).toBe('grants');
      expect(extractAuditEntityName('/')).toBe('system_resource');

      // B1: newline delimiter injection and null vs "" must produce distinct hashes
      const h1 = computeAuditHashV2({
        previousHash: AUDIT_GENESIS_HASH,
        timestampIso: '2026-01-01T00:00:00.000Z',
        action: 'CREATE',
        entityName: 'projects\nfoo',
        entityId: 'bar',
        userId: null,
        organizationId: null,
        payload: {},
      });
      const h2 = computeAuditHashV2({
        previousHash: AUDIT_GENESIS_HASH,
        timestampIso: '2026-01-01T00:00:00.000Z',
        action: 'CREATE',
        entityName: 'projects',
        entityId: 'foo\nbar',
        userId: '',
        organizationId: '',
        payload: {},
      });
      expect(h1).not.toBe(h2);
    });
  });

  describe('Payload-hash recomputation & tamper detection', () => {
    it('passes intact v2 chain even when PostgreSQL JSONB reorders object keys', async () => {
      const chain = buildV2Chain(3);
      // Simulate JSONB returning keys in reversed order
      chain[1].payload = {
        nullable: null,
        tags: ['alpha', 'beta'],
        nested: { a: 'unicode-Ω-1', b: 1 },
        path: '/api/v1/projects/1',
      };
      const svc = new AuditService(makeKeysetDataSource(chain));
      const report = await svc.verifyLedgerIntegrity(SUPER_ADMIN);
      expect(report.status).toBe('INTACT');
      expect(report.completed).toBe(true);
      expect(report.v2PayloadVerifiedCount).toBe(3);
    });

    it('detects tampered nested payload, metadata, hash, and broken genesis/links without leaking raw payload', async () => {
      const secretPayloadText = 'CONFIDENTIAL_GRANT_SECRET_XYZ';
      const tamperedPayload = buildV2Chain(3);
      tamperedPayload[1].payload = { ...tamperedPayload[1].payload, secret: secretPayloadText };
      const r1 = await new AuditService(makeKeysetDataSource(tamperedPayload)).verifyLedgerIntegrity(SUPER_ADMIN);
      expect(r1.status).toBe('TAMPERED');
      expect(r1.failureCategory).toBe('PAYLOAD_MISMATCH');
      expect(r1.tamperedIndex).toBe(1);
      expect(r1.tamperedRecordId).toBe(tamperedPayload[1].id);
      expect(JSON.stringify(r1)).not.toContain(secretPayloadText);

      const tamperedAction = buildV2Chain(2);
      tamperedAction[0].action = 'DELETE';
      const r2 = await new AuditService(makeKeysetDataSource(tamperedAction)).verifyLedgerIntegrity(SUPER_ADMIN);
      expect(r2.status).toBe('TAMPERED');
      expect(r2.failureCategory).toBe('PAYLOAD_MISMATCH');

      const badGenesis = buildV2Chain(2);
      badGenesis[0].previousHash = 'f'.repeat(64);
      const r3 = await new AuditService(makeKeysetDataSource(badGenesis)).verifyLedgerIntegrity(SUPER_ADMIN);
      expect(r3.status).toBe('TAMPERED');
      expect(r3.failureCategory).toBe('INVALID_GENESIS');

      const badLink = buildV2Chain(3);
      badLink[2].previousHash = 'e'.repeat(64);
      const r4 = await new AuditService(makeKeysetDataSource(badLink)).verifyLedgerIntegrity(SUPER_ADMIN);
      expect(r4.status).toBe('TAMPERED');
      expect(r4.failureCategory).toBe('CHAIN_DISCONTINUITY');
      expect(r4.tamperedIndex).toBe(2);
    });

    it('classifies unverifiable legacy pre-v2 rows honestly and verifies reconstructable legacy format', async () => {
      const ts1 = new Date('2025-12-01T00:00:00.000Z');
      const payload1 = { event: 'LEGACY_BILLING' };
      const legacyHash1 = createHash('sha256')
        .update(`${AUDIT_GENESIS_HASH}||${JSON.stringify(payload1)}||${ts1.toISOString()}`)
        .digest('hex');
      const legacyRows = [
        {
          id: 'leg-1',
          chainSeq: '1',
          entityName: 'subscriptions',
          entityId: 'sub-1',
          action: 'CREATE',
          userId: 'u-1',
          hashVersion: 1,
          payload: payload1,
          previousHash: AUDIT_GENESIS_HASH,
          currentHash: legacyHash1,
          createdAt: ts1,
        },
        {
          id: 'leg-2',
          chainSeq: '2',
          entityName: 'v1',
          entityId: 'ent-2',
          action: 'UPDATE',
          userId: 'u-1',
          hashVersion: null,
          payload: { path: '/api/v1/x', method: 'POST', sample: { id: '1' } },
          previousHash: legacyHash1,
          currentHash: 'a'.repeat(64),
          createdAt: new Date('2025-12-01T01:00:00.000Z'),
        },
      ];

      const report = await new AuditService(makeKeysetDataSource(legacyRows)).verifyLedgerIntegrity(SUPER_ADMIN);
      expect(report.status).toBe('INTACT_WITH_LEGACY_UNVERIFIABLE');
      expect(report.completed).toBe(true);
      expect(report.legacyVerifiedCount).toBe(1);
      expect(report.legacyUnverifiableCount).toBe(1);
    });
  });

  describe('Scale (>500 records), pagination completeness, interruption & error handling', () => {
    it('verifies all 1,250 records across 3 keyset pages and catches tampering at index #1,050', async () => {
      const chain = buildV2Chain(1250);
      const okReport = await new AuditService(makeKeysetDataSource(chain)).verifyLedgerIntegrity(
        SUPER_ADMIN,
        { batchSize: 500 },
      );
      expect(okReport.status).toBe('INTACT');
      expect(okReport.completed).toBe(true);
      expect(okReport.totalBlocksVerified).toBe(1250);
      expect(okReport.v2PayloadVerifiedCount).toBe(1250);
      expect(okReport.batchesProcessed).toBe(3);

      // Tamper beyond the old 500-record cap
      chain[1050].payload = { ...chain[1050].payload, mutated: true };
      const badReport = await new AuditService(makeKeysetDataSource(chain)).verifyLedgerIntegrity(
        SUPER_ADMIN,
        { batchSize: 500 },
      );
      expect(badReport.status).toBe('TAMPERED');
      expect(badReport.failureCategory).toBe('PAYLOAD_MISMATCH');
      expect(badReport.tamperedIndex).toBe(1050);
    });

    it('detects duplicate record IDs and returns INCOMPLETE on abort or VERIFICATION_ERROR on DB outage', async () => {
      const chain = buildV2Chain(4);
      const dupDs = {
        isInitialized: true,
        getRepository: vi.fn(() => ({
          createQueryBuilder: vi.fn(() => {
            const qb: any = {
              orderBy: vi.fn().mockReturnThis(),
              addOrderBy: vi.fn().mockReturnThis(),
              take: vi.fn().mockReturnThis(),
              where: vi.fn().mockReturnThis(),
              getMany: vi.fn().mockResolvedValueOnce([chain[0], chain[1]]).mockResolvedValueOnce([chain[1], chain[2]]),
            };
            return qb;
          }),
        })),
      } as any;
      const dupReport = await new AuditService(dupDs).verifyLedgerIntegrity(SUPER_ADMIN, { batchSize: 2 });
      expect(dupReport.status).toBe('TAMPERED');
      expect(dupReport.failureCategory).toBe('DUPLICATE_RECORD');

      const controller = new AbortController();
      controller.abort();
      const abortReport = await new AuditService(makeKeysetDataSource(chain)).verifyLedgerIntegrity(
        SUPER_ADMIN,
        { signal: controller.signal },
      );
      expect(abortReport.status).toBe('INCOMPLETE');
      expect(abortReport.completed).toBe(false);
      expect(abortReport.failureCategory).toBe('TIMEOUT_OR_ABORTED');

      const errReport = await new AuditService(
        makeKeysetDataSource(buildV2Chain(600), { failOnBatch: 2 }),
      ).verifyLedgerIntegrity(SUPER_ADMIN, { batchSize: 500 });
      expect(errReport.status).toBe('VERIFICATION_ERROR');
      expect(errReport.completed).toBe(false);
      expect(errReport.totalBlocksVerified).toBe(500);
      expect(errReport.failureCategory).toBe('DATABASE_ERROR');
    });
  });

  describe('Authorization & Migration 025 invariants', () => {
    it('rejects non-SuperAdmin verification requests with ForbiddenException', async () => {
      const svc = new AuditService(makeKeysetDataSource(buildV2Chain(2)));
      await expect(svc.verifyLedgerIntegrity(ORG_ADMIN)).rejects.toThrow(ForbiddenException);
    });

    it('migration 025 defines chain_seq, hash_version, organization_id, idempotent backfill guard, and UPDATE/DELETE/TRUNCATE triggers', () => {
      const sql = readFileSync(
        resolve(__dirname, '../../database/migrations/025_slice5_audit_integrity.sql'),
        'utf8',
      );
      expect(sql).toContain('chain_seq');
      expect(sql).toContain('GENERATED ALWAYS AS IDENTITY');
      expect(sql).toContain('hash_version');
      expect(sql).toContain('organization_id');
      expect(sql).toContain('idx_audit_logs_chain_seq');
      expect(sql).toContain('NOT v_trigger_exists');
      expect(sql).toContain('a.hash_version IS NULL OR a.hash_version < 2');
      expect(sql).toContain('BEFORE UPDATE OR DELETE ON public.audit_logs');
      expect(sql).toContain('BEFORE TRUNCATE ON public.audit_logs');
      expect(sql).toContain('SET search_path = public, pg_temp');
      expect(sql).toContain('prevent_audit_log_mutation');
      expect(sql).not.toMatch(/DROP TABLE/i);
      expect(sql).not.toMatch(/TRUNCATE\s+TABLE/i);
    });
  });
});
