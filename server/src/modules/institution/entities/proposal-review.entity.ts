import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Proposal } from './proposal.entity';

export type ReviewStage = 'SUPERVISOR' | 'INTERNAL' | 'EXTERNAL';
export type ReviewDecision = 'APPROVED' | 'REVISION_REQUESTED' | 'REJECTED';

@Entity('proposal_reviews')
export class ProposalReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'proposal_id', type: 'uuid' })
  proposalId: string;

  @ManyToOne(() => Proposal, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'proposal_id' })
  proposal?: Proposal;

  @Index()
  @Column({ name: 'reviewer_id', type: 'uuid' })
  reviewerId: string;

  @Column({ type: 'varchar', length: 40 })
  stage: ReviewStage;

  @Column({ type: 'varchar', length: 40 })
  decision: ReviewDecision;

  @Column({ name: 'rubric_score', type: 'int', nullable: true })
  rubricScore?: number;

  @Column({ type: 'text' })
  comments: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
