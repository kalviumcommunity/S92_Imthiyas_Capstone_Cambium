import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('upload_artifacts')
export class UploadArtifact {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'original_name', type: 'varchar', length: 255 })
  originalName: string;

  @Column({ name: 'sanitized_name', type: 'varchar', length: 255 })
  sanitizedName: string;

  @Column({ name: 'stored_file_name', type: 'varchar', length: 300 })
  storedFileName: string;

  @Column({ name: 'mime_type', type: 'varchar', length: 150 })
  mimeType: string;

  @Column({ name: 'size_bytes', type: 'integer' })
  sizeBytes: number;

  @Column({ name: 'sha256_hash', type: 'varchar', length: 64 })
  sha256Hash: string;

  @Index()
  @Column({ name: 'uploader_id', type: 'varchar', length: 120 })
  uploaderId: string;

  @Column({ name: 'data_classification', type: 'varchar', length: 30, default: 'CONFIDENTIAL' })
  dataClassification: string;

  @Index()
  @Column({ name: 'workspace_id', type: 'uuid', nullable: true })
  workspaceId?: string | null;

  @Column({ name: 'ai_processing_allowed', type: 'boolean', default: false })
  aiProcessingAllowed: boolean;

  @Column({ name: 'file_path', type: 'text' })
  filePath: string;

  @Column({ name: 'storage_backend', type: 'varchar', length: 32, default: 'local' })
  storageBackend: string;

  @Column({ name: 'storage_key', type: 'varchar', length: 400, nullable: true })
  storageKey?: string | null;

  @Column({ name: 'storage_state', type: 'varchar', length: 24, default: 'COMMITTED' })
  storageState: string;

  @Column({ name: 'verified_at', type: 'timestamptz', nullable: true })
  verifiedAt?: Date | null;

  @CreateDateColumn({ name: 'uploaded_at', type: 'timestamptz' })
  uploadedAt: Date;
}
