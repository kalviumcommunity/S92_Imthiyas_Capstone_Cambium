import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
  Index,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { ResearchOpportunity } from '../../opportunities/entities/research-opportunity.entity';

export enum OpportunityPipelineStage {
  SAVED = 'SAVED',
  REVIEWING = 'REVIEWING',
  INTERESTED = 'INTERESTED',
  PREPARING = 'PREPARING',
  SUBMITTED = 'SUBMITTED',
  CLOSED = 'CLOSED',
  ARCHIVED = 'ARCHIVED',
}

@Entity('bookmarks')
@Unique(['userId', 'opportunityId'])
export class Bookmark {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, (user) => user.bookmarks, {
    onDelete: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Index()
  @Column({ name: 'opportunity_id', type: 'uuid' })
  opportunityId: string;

  @ManyToOne(() => ResearchOpportunity, (opp) => opp.bookmarks, {
    onDelete: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({ name: 'opportunity_id' })
  opportunity: ResearchOpportunity;

  @Column({
    name: 'pipeline_stage',
    type: 'varchar',
    length: 32,
    default: OpportunityPipelineStage.SAVED,
  })
  pipelineStage: OpportunityPipelineStage;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
