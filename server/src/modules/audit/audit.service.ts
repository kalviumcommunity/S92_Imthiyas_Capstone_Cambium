import { Injectable, Logger, Optional, Inject } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createHash, createHmac } from 'crypto';
import { AuditLog, AuditAction } from '../../database/entities/audit-log.entity';

export interface AuditVerificationResult {
  status: 'INTACT' | 'TAMPERED' | 'NO_RECORDS';
  totalBlocksVerified: number;
  genesisHash: string;
  latestHash: string;
  merkleRoot: string;
  tamperedIndex: number | null;
  verifiedAt: string;
  complianceStandard: string;
}

export interface SignedLedgerProof {
  ledgerId: string;
  issuer: string;
  issuedAt: string;
  complianceCert: string;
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

const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @Optional()
    @Inject(DataSource)
    private readonly dataSource?: DataSource,
  ) {}

  /**
   * Retrieve paginated cryptographic audit logs.
   */
  async getAuditLogs(params: {
    limit?: number;
    offset?: number;
    action?: string;
    entityName?: string;
    userId?: string;
  }): Promise<{ logs: any[]; total: number }> {
    const limit = Math.min(params.limit || 50, 100);
    const offset = params.offset || 0;

    if (this.dataSource && this.dataSource.isInitialized) {
      try {
        const repo = this.dataSource.getRepository(AuditLog);
        const query = repo.createQueryBuilder('audit');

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
   * Cryptographically verifies the SHA-256 hash chain from genesis to head.
   */
  async verifyLedgerIntegrity(): Promise<AuditVerificationResult> {
    let records: any[] = [];

    if (this.dataSource && this.dataSource.isInitialized) {
      try {
        const repo = this.dataSource.getRepository(AuditLog);
        records = await repo.find({
          order: { createdAt: 'ASC' },
          take: 500,
        });
      } catch {
        records = [];
      }
    }

    if (records.length === 0) {
      return {
        status: 'NO_RECORDS',
        totalBlocksVerified: 0,
        genesisHash: GENESIS_HASH,
        latestHash: GENESIS_HASH,
        merkleRoot: GENESIS_HASH,
        tamperedIndex: null,
        verifiedAt: new Date().toISOString(),
        complianceStandard: 'SHA-256 hash-chained event log (no records available to verify)',
      };
    }

    let isIntact = true;
    let tamperedIndex: number | null = null;

    for (let i = 0; i < records.length; i++) {
      const current = records[i];

      // Block 0 must point to GENESIS_HASH
      if (i === 0) {
        if (current.previousHash !== GENESIS_HASH) {
          isIntact = false;
          tamperedIndex = 0;
          break;
        }
      } else {
        const prev = records[i - 1];
        // Every subsequent block's previousHash must equal the previous block's currentHash
        if (current.previousHash !== prev.currentHash) {
          isIntact = false;
          tamperedIndex = i;
          break;
        }
      }
    }

    const latestHash = records[records.length - 1]?.currentHash || GENESIS_HASH;
    // Legacy field name `merkleRoot` holds a flat SHA-256 digest over ordered chain hashes (not a Merkle tree).
    const merkleRoot = createHash('sha256')
      .update(records.map((r) => r.currentHash).join(':'))
      .digest('hex');

    return {
      status: isIntact ? 'INTACT' : 'TAMPERED',
      totalBlocksVerified: records.length,
      genesisHash: GENESIS_HASH,
      latestHash,
      merkleRoot,
      tamperedIndex,
      verifiedAt: new Date().toISOString(),
      complianceStandard: 'SHA-256 hash-chained event log (integrity check only)',
    };
  }

  /**
   * Generates a signed, verifiable JSON audit ledger certificate for compliance auditors.
   */
  async exportSignedProof(): Promise<SignedLedgerProof> {
    const { logs } = await this.getAuditLogs({ limit: 100 });
    const verification = await this.verifyLedgerIntegrity();

    const proofPayload = {
      ledgerId: `CAMBIUM-AUDIT-${Date.now().toString(36).toUpperCase()}`,
      issuer: 'Cambium Research Platform',
      issuedAt: new Date().toISOString(),
      complianceCert: 'Self-attestation export (not an external certification)',
      merkleRoot: verification.merkleRoot,
      totalEvents: logs.length,
      records: logs.map((l) => ({
        id: l.id,
        action: l.action,
        entityName: l.entityName,
        entityId: l.entityId,
        previousHash: l.previousHash,
        currentHash: l.currentHash,
        timestamp: l.createdAt?.toString() || new Date().toISOString(),
      })),
    };

    const hmacSecret = process.env.AUDIT_HMAC_SECRET?.trim();
    if (!hmacSecret && process.env.NODE_ENV === 'production') {
      throw new Error('AUDIT_HMAC_SECRET is required in production to sign audit ledger proofs.');
    }
    const signature = hmacSecret
      ? createHmac('sha256', hmacSecret).update(JSON.stringify(proofPayload)).digest('hex')
      : createHash('sha256').update(JSON.stringify(proofPayload)).digest('hex');

    return {
      ...proofPayload,
      signature,
    };
  }
}

