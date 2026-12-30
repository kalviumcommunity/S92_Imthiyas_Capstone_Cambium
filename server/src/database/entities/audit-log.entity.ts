import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type AuditAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'COMPLIANCE_VERIFY';

@Entity('audit_logs')
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ name: 'chain_seq', type: 'bigint', insert: false, update: false, nullable: true })
  chainSeq?: string | null;

  @Index()
  @Column({ name: 'entity_name', type: 'varchar', length: 100 })
  entityName: string;

  @Index()
  @Column({ name: 'entity_id', type: 'varchar', length: 100 })
  entityId: string;

  @Column({ type: 'varchar', length: 50 })
  action: AuditAction;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId?: string | null;

  @Index()
  @Column({ name: 'organization_id', type: 'uuid', nullable: true })
  organizationId?: string | null;

  @Column({ name: 'hash_version', type: 'smallint', nullable: true, default: 1 })
  hashVersion?: number | null;

  @Column({ type: 'jsonb', default: {} })
  payload: Record<string, any>;

  @Column({ name: 'previous_hash', type: 'varchar', length: 64 })
  previousHash: string;

  /**
   * Cryptographic SHA-256 chain receipt.
   * v2 canonical format: SHA256(v2\npreviousHash\ntimestampIso\naction\nentityName\nentityId\nuserId\norganizationId\ncanonicalJson(payload))
   */
  @Index()
  @Column({ name: 'current_hash', type: 'varchar', length: 64 })
  currentHash: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
