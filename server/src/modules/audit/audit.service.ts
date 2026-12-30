import { ForbiddenException, Injectable, Logger, Optional, Inject } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createHash, createHmac } from 'crypto';
import { AuditLog } from '../../database/entities/audit-log.entity';
import type { AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';
import {
  AUDIT_GENESIS_HASH,
  normalizeAuditTimestampIso,
  verifyAuditRecordHash,
} from './audit-hash.util';

export type AuditFailureCategory =
  | 'INVALID_GENESIS'
  | 'CHAIN_DISCONTINUITY'
  | 'PAYLOAD_MISMATCH'
  | 'DUPLICATE_RECORD'
  | 'TIMEOUT_OR_ABORTED'
  | 'DATABASE_ERROR';

export type AuditVerificationStatus =
  | 'INTACT'
  | 'INTACT_WITH_LEGACY_UNVERIFIABLE'
  | 'TAMPERED'
  | 'INCOMPLETE'
  | 'VERIFICATION_ERROR'
  | 'NO_RECORDS';

export interface AuditVerificationOptions {
  batchSize?: number;
  maxDurationMs?: number;
  signal?: AbortSignal;
}

export interface AuditVerificationResult {
  status: AuditVerificationStatus;
  completed: boolean;
  totalBlocksVerified: number;
  v2PayloadVerifiedCount: number;
  legacyVerifiedCount: number;
  legacyUnverifiableCount: number;
  batchesProcessed: number;
  genesisHash: string;
  latestHash: string;
  /** Legacy field name holding an incremental SHA-256 digest over ordered chain hashes (not a Merkle tree). */
  merkleRoot: string;
  tamperedIndex: number | null;
  tamperedRecordId: string | null;
  tamperedCreatedAt: string | null;
  failureCategory: AuditFailureCategory | null;
  verifiedAt: string;
  complianceStandard: string;
}

export interface SignedLedgerProof {
  ledgerId: string;
  issuer: string;
  issuedAt: string;
  complianceCert: string;
  proofScope: 'platform_full_chain' | 'org_export_slice';
  verificationStatus: AuditVerificationStatus | 'NOT_VERIFIED_ORG_SLICE';
  completed: boolean;
  verifiedBlockCount: number;
  totalExportedRecords: number;
  signatureAlgorithm: 'hmac-sha256' | 'sha256-unsigned-dev';
  merkleRoot: string;
  totalEvents: number;
  signature: string;
  records: Array<{
    id: string;
    action: string;
    entityName: string;
    entityId: string;
    previousHash: string;
    currentHash: string;
    timestamp: string;
  }>;
}

const DEFAULT_VERIFY_BATCH_SIZE = 500;
const DEFAULT_VERIFY_MAX_DURATION_MS = 30_000;

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @Optional()
    @Inject(DataSource)
    private readonly dataSource?: DataSource,
  ) {}

  /**
   * Retrieve paginated tamper-evident audit logs scoped to the caller's institution (or self on /my).
   * Prefers immutable audit.organization_id snapshot when populated; falls back to users.organization_id for legacy rows.
   */
  async getAuditLogs(
    params: {
      limit?: number;
      offset?: number;
      action?: string;
      entityName?: string;
      userId?: string;
    },
    actor?: AuthenticatedUser,
  ): Promise<{ logs: any[]; total: number }> {
    const limit = Math.min(Math.max(Number(params.limit) || 50, 1), 100);
    const offset = Math.max(Number(params.offset) || 0, 0);

    const isSelfRead = Boolean(actor?.id && params.userId && params.userId === actor.id);
    const isSuperAdmin = actor?.role === UserRole.SUPER_ADMIN;

    // Fail closed for non-SuperAdmin org-scoped reads lacking organization context
    if (actor && !isSuperAdmin && !isSelfRead && !actor.organizationId) {
      return { logs: [], total: 0 };
    }

    if (this.dataSource && this.dataSource.isInitialized) {
      try {
        const repo = this.dataSource.getRepository(AuditLog);
        const query = repo.createQueryBuilder('audit');

        if (actor && !isSuperAdmin && !isSelfRead) {
          query
            .leftJoin('users', 'u', 'u.id = audit.user_id')
            .andWhere(
              '(audit.organization_id = :actorOrgId OR (audit.organization_id IS NULL AND u.organization_id = :actorOrgId))',
              { actorOrgId: actor.organizationId },
            );
        }

        if (params.action) {
          query.andWhere('audit.action = :action', { action: params.action });
        }
        if (params.entityName) {
          query.andWhere('audit.entity_name = :entityName', { entityName: params.entityName });
        }
        if (params.userId) {
          query.andWhere('audit.user_id = :userId', { userId: params.userId });
        }

        const [items, total] = await query
          .orderBy('audit.created_at', 'DESC')
          .addOrderBy('audit.id', 'DESC')
          .skip(offset)
          .take(limit)
          .getManyAndCount();

        if (total > 0 || process.env.NODE_ENV === 'production') {
          return { logs: items, total };
        }
      } catch (err: any) {
        if (process.env.NODE_ENV === 'production') {
          this.logger.error(`Failed to query audit ledger: ${err.message}`);
          return { logs: [], total: 0 };
        }
        this.logger.warn(`Could not query database audit repo: ${err.message}. Using resilient fallback.`);
      }
    }

    return { logs: [], total: 0 };
  }

  /**
   * Keyset-paginated cryptographic verification of the complete platform-wide SHA-256 hash chain.
   * - Restricted strictly to SuperAdmin (global cross-tenant chain).
   * - Walks the full ledger in bounded O(batchSize) memory using monotonic chain_seq cursor
   *   (immune to same-millisecond UUIDv4 forks and TIMESTAMPTZ microsecond truncation).
   * - Recomputes canonical JSON v2 payload hashes; honestly classifies unverifiable pre-v2 rows.
   * - Returns VERIFICATION_ERROR (completed: false) whenever DB is uninitialized or errors occur.
   * - Never exposes raw payload contents in failure diagnostics.
   */
  async verifyLedgerIntegrity(
    actor?: AuthenticatedUser,
    options?: AuditVerificationOptions,
  ): Promise<AuditVerificationResult> {
    if (actor && actor.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Platform-wide audit hash-chain verification is restricted to SuperAdmin.',
      );
    }

    const batchSize = Math.min(
      Math.max(Number(options?.batchSize) || DEFAULT_VERIFY_BATCH_SIZE, 1),
      2000,
    );
    const maxDurationMs = Math.max(Number(options?.maxDurationMs) || DEFAULT_VERIFY_MAX_DURATION_MS, 1);
    const startMs = Date.now();
    const signal = options?.signal;

    const buildResult = (
      overrides: Partial<AuditVerificationResult> & {
        status: AuditVerificationStatus;
        completed: boolean;
      },
    ): AuditVerificationResult => ({
      totalBlocksVerified: 0,
      v2PayloadVerifiedCount: 0,
      legacyVerifiedCount: 0,
      legacyUnverifiableCount: 0,
      batchesProcessed: 0,
      genesisHash: AUDIT_GENESIS_HASH,
      latestHash: AUDIT_GENESIS_HASH,
      merkleRoot: AUDIT_GENESIS_HASH,
      tamperedIndex: null,
      tamperedRecordId: null,
      tamperedCreatedAt: null,
      failureCategory: null,
      verifiedAt: new Date().toISOString(),
      complianceStandard:
        'SHA-256 hash-chained event log (tamper evidence only; not external non-repudiation)',
      ...overrides,
    });

    if (!this.dataSource || !this.dataSource.isInitialized) {
      return buildResult({
        status: 'VERIFICATION_ERROR',
        completed: false,
        failureCategory: 'DATABASE_ERROR',
        complianceStandard: 'SHA-256 hash-chained event log (database connection unavailable)',
      });
    }

    const repo = this.dataSource.getRepository(AuditLog);
    const useKeysetQueryBuilder = typeof repo.createQueryBuilder === 'function';

    let cursorSeq: string | null = null;
    let expectedPreviousHash = AUDIT_GENESIS_HASH;
    let latestHash = AUDIT_GENESIS_HASH;
    let rollingDigest: string | null = null;
    let totalBlocksVerified = 0;
    let v2PayloadVerifiedCount = 0;
    let legacyVerifiedCount = 0;
    let legacyUnverifiableCount = 0;
    let batchesProcessed = 0;
    const seenIds = new Set<string>();

    const fetchNextBatch = async (): Promise<AuditLog[]> => {
      if (useKeysetQueryBuilder) {
        const qb = repo
          .createQueryBuilder('audit')
          .orderBy('audit.chain_seq', 'ASC')
          .take(batchSize);

        if (cursorSeq !== null) {
          qb.where('audit.chain_seq > :cursorSeq', { cursorSeq });
        }
        return qb.getMany();
      }

      if (batchesProcessed > 0) return [];
      return repo.find({ order: { chainSeq: 'ASC' as any, createdAt: 'ASC', id: 'ASC' } as any });
    };

    try {
      while (true) {
        if (signal?.aborted || Date.now() - startMs > maxDurationMs) {
          return buildResult({
            status: 'INCOMPLETE',
            completed: false,
            totalBlocksVerified,
            v2PayloadVerifiedCount,
            legacyVerifiedCount,
            legacyUnverifiableCount,
            batchesProcessed,
            latestHash,
            merkleRoot: rollingDigest ?? AUDIT_GENESIS_HASH,
            failureCategory: 'TIMEOUT_OR_ABORTED',
          });
        }

        const batch = await fetchNextBatch();
        if (!Array.isArray(batch) || batch.length === 0) {
          break;
        }
        batchesProcessed++;

        for (const current of batch) {
          const currentIndex = totalBlocksVerified;
          const createdAtDate =
            current.createdAt instanceof Date ? current.createdAt : new Date(current.createdAt);
          const createdAtIso = Number.isNaN(createdAtDate.getTime())
            ? null
            : createdAtDate.toISOString();

          if (seenIds.has(current.id)) {
            return buildResult({
              status: 'TAMPERED',
              completed: true,
              totalBlocksVerified,
              v2PayloadVerifiedCount,
              legacyVerifiedCount,
              legacyUnverifiableCount,
              batchesProcessed,
              latestHash,
              merkleRoot: rollingDigest ?? AUDIT_GENESIS_HASH,
              tamperedIndex: currentIndex,
              tamperedRecordId: current.id,
              tamperedCreatedAt: createdAtIso,
              failureCategory: 'DUPLICATE_RECORD',
            });
          }
          seenIds.add(current.id);
          if (seenIds.size > batchSize * 2) {
            const oldest = seenIds.values().next().value;
            if (oldest) seenIds.delete(oldest);
          }

          // Case-insensitive linkage check matching timingSafeHexEqual
          if (String(current.previousHash ?? '').toLowerCase() !== expectedPreviousHash.toLowerCase()) {
            return buildResult({
              status: 'TAMPERED',
              completed: true,
              totalBlocksVerified,
              v2PayloadVerifiedCount,
              legacyVerifiedCount,
              legacyUnverifiableCount,
              batchesProcessed,
              latestHash,
              merkleRoot: rollingDigest ?? AUDIT_GENESIS_HASH,
              tamperedIndex: currentIndex,
              tamperedRecordId: current.id,
              tamperedCreatedAt: createdAtIso,
              failureCategory: currentIndex === 0 ? 'INVALID_GENESIS' : 'CHAIN_DISCONTINUITY',
            });
          }

          const hashOutcome = verifyAuditRecordHash(current);
          if (hashOutcome === 'PAYLOAD_MISMATCH') {
            return buildResult({
              status: 'TAMPERED',
              completed: true,
              totalBlocksVerified,
              v2PayloadVerifiedCount,
              legacyVerifiedCount,
              legacyUnverifiableCount,
              batchesProcessed,
              latestHash,
              merkleRoot: rollingDigest ?? AUDIT_GENESIS_HASH,
              tamperedIndex: currentIndex,
              tamperedRecordId: current.id,
              tamperedCreatedAt: createdAtIso,
              failureCategory: 'PAYLOAD_MISMATCH',
            });
          }

          if (hashOutcome === 'VERIFIED_V2') {
            v2PayloadVerifiedCount++;
          } else if (hashOutcome === 'VERIFIED_LEGACY') {
            legacyVerifiedCount++;
          } else {
            legacyUnverifiableCount++;
          }

          expectedPreviousHash = String(current.currentHash).toLowerCase();
          latestHash = current.currentHash;
          rollingDigest = createHash('sha256')
            .update(rollingDigest === null ? current.currentHash : `${rollingDigest}:${current.currentHash}`)
            .digest('hex');

          totalBlocksVerified++;
          cursorSeq = current.chainSeq != null ? String(current.chainSeq) : String(currentIndex + 1);
        }

        if (batch.length < batchSize) {
          break;
        }
      }
    } catch (err: any) {
      this.logger.error(`Audit verification interrupted by operational error: ${err?.message || 'unknown'}`);
      return buildResult({
        status: 'VERIFICATION_ERROR',
        completed: false,
        totalBlocksVerified,
        v2PayloadVerifiedCount,
        legacyVerifiedCount,
        legacyUnverifiableCount,
        batchesProcessed,
        latestHash,
        merkleRoot: rollingDigest ?? AUDIT_GENESIS_HASH,
        failureCategory: 'DATABASE_ERROR',
      });
    }

    if (totalBlocksVerified === 0) {
      return buildResult({
        status: 'NO_RECORDS',
        completed: true,
        complianceStandard: 'SHA-256 hash-chained event log (no records available to verify)',
      });
    }

    const finalStatus: AuditVerificationStatus =
      legacyUnverifiableCount > 0 ? 'INTACT_WITH_LEGACY_UNVERIFIABLE' : 'INTACT';

    return buildResult({
      status: finalStatus,
      completed: true,
      totalBlocksVerified,
      v2PayloadVerifiedCount,
      legacyVerifiedCount,
      legacyUnverifiableCount,
      batchesProcessed,
      latestHash,
      merkleRoot: rollingDigest ?? AUDIT_GENESIS_HASH,
      complianceStandard:
        legacyUnverifiableCount > 0
          ? 'SHA-256 hash-chained event log (all chain links valid; legacy pre-v2 rows lacked full preimage)'
          : 'SHA-256 v2 canonical hash-chained event log (full chain and payload integrity verified)',
    });
  }

  /**
   * Generates a signed JSON audit ledger proof embedding explicit scope, verification status,
   * and signature algorithm so tampered/incomplete/org-slice exports can never be mistaken for
   * a fully verified global chain attestation.
   */
  async exportSignedProof(actor: AuthenticatedUser): Promise<SignedLedgerProof> {
    if (!actor?.id) {
      throw new ForbiddenException('Authenticated actor identity is required to export audit proofs.');
    }
    const isSuperAdmin = actor.role === UserRole.SUPER_ADMIN;
    if (!isSuperAdmin && !actor.organizationId) {
      throw new ForbiddenException(
        'An active institutional organization context is required to export audit proofs.',
      );
    }

    const { logs } = await this.getAuditLogs({ limit: 100 }, actor);

    let verificationStatus: AuditVerificationStatus | 'NOT_VERIFIED_ORG_SLICE' =
      'NOT_VERIFIED_ORG_SLICE';
    let completed = false;
    let verifiedBlockCount = 0;
    let merkleRoot: string;

    if (isSuperAdmin) {
      const report = await this.verifyLedgerIntegrity(actor);
      verificationStatus = report.status;
      completed = report.completed;
      verifiedBlockCount = report.totalBlocksVerified;
      merkleRoot = report.merkleRoot;
    } else {
      merkleRoot = createHash('sha256')
        .update(logs.map((r) => r.currentHash).join(':'))
        .digest('hex');
    }

    const hmacSecret = process.env.AUDIT_HMAC_SECRET?.trim();
    if (!hmacSecret && process.env.NODE_ENV === 'production') {
      throw new Error('AUDIT_HMAC_SECRET is required in production to sign audit ledger proofs.');
    }
    const signatureAlgorithm: SignedLedgerProof['signatureAlgorithm'] = hmacSecret
      ? 'hmac-sha256'
      : 'sha256-unsigned-dev';

    const proofPayload = {
      ledgerId: `CAMBIUM-AUDIT-${Date.now().toString(36).toUpperCase()}`,
      issuer: 'Cambium Research Platform',
      issuedAt: new Date().toISOString(),
      complianceCert: 'Self-attestation export (not an external certification)',
      proofScope: (isSuperAdmin ? 'platform_full_chain' : 'org_export_slice') as SignedLedgerProof['proofScope'],
      verificationStatus,
      completed,
      verifiedBlockCount,
      totalExportedRecords: logs.length,
      signatureAlgorithm,
      merkleRoot,
      totalEvents: logs.length,
      records: logs.map((l) => {
        let timestamp: string;
        try {
          timestamp = normalizeAuditTimestampIso(l.createdAt);
        } catch {
          timestamp = new Date().toISOString();
        }
        return {
          id: l.id,
          action: l.action,
          entityName: l.entityName,
          entityId: l.entityId,
          previousHash: l.previousHash,
          currentHash: l.currentHash,
          timestamp,
        };
      }),
    };

    const signature = hmacSecret
      ? createHmac('sha256', hmacSecret).update(JSON.stringify(proofPayload)).digest('hex')
      : createHash('sha256').update(JSON.stringify(proofPayload)).digest('hex');

    return {
      ...proofPayload,
      signature,
    };
  }
}
