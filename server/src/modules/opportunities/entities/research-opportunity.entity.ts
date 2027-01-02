import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  ManyToMany,
  JoinTable,
  JoinColumn,
  Index,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Tag } from './tag.entity';
import { Bookmark } from '../../bookmarks/entities/bookmark.entity';
import { Notification } from '../../notifications/entities/notification.entity';
import { pgvectorTransformer } from '../../../common/transformers/pgvector.transformer';

export enum OpportunityType {
  GRANT = 'Grant',
  CFP = 'CFP',
  JOURNAL = 'Journal',
  PAPER = 'Paper',
}

@Entity('research_opportunities')
export class ResearchOpportunity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Index()
  @Column({
    type: 'enum',
    enum: OpportunityType,
  })
  type: OpportunityType;

  @Column({ type: 'varchar', length: 255 })
  organization: string;

  @Index()
  @Column({ type: 'timestamptz', nullable: true })
  deadline?: Date;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  link?: string;

  /**
   * Data provenance source indicator (e.g. ORIGINAL_FUNDER, OPENALEX_INGESTION, GRANTS_GOV, NSF_FASTLANE, USER_SUBMISSION).
   * Ensures data integrity and institutional compliance audit trails.
   */
  @Column({ type: 'varchar', length: 50, default: 'ORIGINAL_FUNDER' })
  provenance: string;

  @Index()
  @Column({ name: 'canonical_identifier', type: 'varchar', length: 255, nullable: true })
  canonicalIdentifier?: string | null;

  @Column({ name: 'is_archived', type: 'boolean', default: false })
  isArchived: boolean;

  @Column({ name: 'last_verified_at', type: 'timestamptz', nullable: true })
  lastVerifiedAt?: Date | null;

  @Index()
  @Column({ name: 'organization_id', type: 'uuid', nullable: true })
  organizationId?: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById?: string;

  @ManyToOne(() => User, (user) => user.createdOpportunities, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'created_by_id' })
  createdBy?: User;

  @ManyToMany(() => Tag, (tag) => tag.opportunities, {
    cascade: ['insert', 'update'],
  })
  @JoinTable({
    name: 'opportunity_tags',
    joinColumn: { name: 'opportunity_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'tag_id', referencedColumnName: 'id' },
  })
  tags: Tag[];

  /**
   * pgvector column for AI semantic embeddings (768 dimensions for Google Gemini text-embedding-004).
   * Supports cosine distance (<=>) and L2 distance (<->) queries in PostgreSQL with HNSW indexing.
   */
  @Column({
    type: 'text',
    nullable: true,
    select: false,
    transformer: pgvectorTransformer,
  })
  embedding?: number[];

  @Column({ name: 'embedding_model', type: 'varchar', length: 120, nullable: true })
  embeddingModel?: string | null;

  @Column({
    name: 'embedding_space_status',
    type: 'varchar',
    length: 32,
    default: 'legacy_unverified',
  })
  embeddingSpaceStatus: string;

  @OneToMany(() => Bookmark, (bookmark) => bookmark.opportunity)
  bookmarks: Bookmark[];

  @OneToMany(() => Notification, (notification) => notification.opportunity)
  notifications: Notification[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
