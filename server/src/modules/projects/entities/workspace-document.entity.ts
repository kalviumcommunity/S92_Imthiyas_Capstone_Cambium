import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { GroupProject } from './group-project.entity';

@Entity('workspace_documents')
export class WorkspaceDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'project_id', type: 'uuid' })
  projectId: string;

  @ManyToOne(() => GroupProject, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project?: GroupProject;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ name: 'doc_type', type: 'varchar', length: 40, default: 'MANUSCRIPT' })
  docType: 'MANUSCRIPT' | 'PROPOSAL' | 'NOTES' | 'PROTOCOL';

  @Column({ type: 'text', default: '' })
  content: string;

  @Column({ type: 'integer', default: 1 })
  version: number;

  @Column({ name: 'last_edited_by', type: 'uuid', nullable: true })
  lastEditedBy?: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
