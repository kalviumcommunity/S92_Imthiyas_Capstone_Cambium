import {
  Injectable,
  BadRequestException,
  NotFoundException,
  PayloadTooLargeException,
  ForbiddenException,
  Logger,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import * as path from 'path';
import * as crypto from 'crypto';
import { randomUUID } from 'crypto';
import type { Readable } from 'node:stream';
import { UploadArtifact } from './entities/upload-artifact.entity';
import {
  ArtifactStorageProvider,
  StorageBackendType,
  StorageDescriptor,
} from './storage/artifact-storage.provider';
import { LocalDiskStorageProvider } from './storage/local-disk-storage.provider';
import { S3CompatibleStorageProvider } from './storage/s3-compatible-storage.provider';
import { ProjectMember } from '../projects/entities/project-member.entity';
import { DocumentParserService } from '../reader/document-parser.service';
import { SharingService } from '../sharing/sharing.service';
import {
  activeMembershipWhere,
  isMembershipActive,
} from '../../common/authz/active-membership.util';
import type { AuthenticatedUser } from '../auth/guards/jwt-auth.guard';

export type DataClassification = 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'RESTRICTED';

export interface ArtifactGovernanceOptions {
  dataClassification?: DataClassification;
  workspaceId?: string;
  aiProcessingAllowed?: boolean;
}

export interface UploadedArtifactMetadata {
  id: string;
  originalName: string;
  sanitizedName: string;
  storedFileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256Hash: string;
  uploadedAt: string;
  uploaderId?: string;
  dataClassification?: DataClassification;
  workspaceId?: string;
  aiProcessingAllowed?: boolean;
  filePath: string;
  storageBackend?: StorageBackendType;
  storageKey?: string;
  storageState?: string;
}

export interface StorageReconciliationReport {
  backend: StorageBackendType;
  durable: boolean;
  checkedDbRecords: number;
  checkedStorageKeys: number;
  dbRowsMissingObject: Array<{ id: string; storageKey: string; storageState: string }>;
  storageOrphansWithoutDbRow: string[];
  hashMismatches: Array<{ id: string; storageKey: string }>;
}

export const ALLOWED_FILE_EXTENSIONS = new Set([
  '.pdf',
  '.docx',
  '.csv',
  '.xlsx',
  '.bib',
  '.tex',
  '.json',
]);

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'application/x-bibtex',
  'application/x-latex',
  'application/json',
]);

export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 Megabytes

@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);
  private readonly uploadDir: string;
  private readonly storage: ArtifactStorageProvider;
  private readonly metadataStore = new Map<string, UploadedArtifactMetadata>();

  constructor(
    @Optional()
    @InjectRepository(UploadArtifact)
    private readonly artifactRepo?: Repository<UploadArtifact>,
    @Optional()
    @InjectRepository(ProjectMember)
    private readonly projectMemberRepo?: Repository<ProjectMember>,
    @Optional()
    private readonly documentParser?: DocumentParserService,
    @Optional()
    private readonly sharingService?: SharingService,
    @Optional()
    storageProvider?: ArtifactStorageProvider,
  ) {
    this.uploadDir = path.resolve(process.cwd(), 'uploads', 'artifacts');
    if (storageProvider) {
      this.storage = storageProvider;
    } else if ((process.env.ARTIFACT_STORAGE_BACKEND || 'local').toLowerCase() === 's3') {
      this.storage = new S3CompatibleStorageProvider();
    } else {
      this.storage = new LocalDiskStorageProvider(this.uploadDir);
    }
    this.ensureUploadDirectory();
  }

  private resolveStorageKey(meta: Pick<UploadedArtifactMetadata, 'storageKey' | 'storedFileName'>): string {
    return meta.storageKey || meta.storedFileName;
  }

  getStorageStatus(): StorageDescriptor {
    return this.storage.describe();
  }

  async getArtifactStream(meta: UploadedArtifactMetadata): Promise<Readable> {
    return this.storage.getObjectStream(this.resolveStorageKey(meta));
  }

  async getArtifactBuffer(meta: UploadedArtifactMetadata): Promise<Buffer> {
    return this.storage.getObjectBuffer(this.resolveStorageKey(meta));
  }

  private toMetadata(entity: UploadArtifact): UploadedArtifactMetadata {
    return {
      id: entity.id,
      originalName: entity.originalName,
      sanitizedName: entity.sanitizedName,
      storedFileName: entity.storedFileName,
      mimeType: entity.mimeType,
      sizeBytes: entity.sizeBytes,
      sha256Hash: entity.sha256Hash,
      uploadedAt:
        entity.uploadedAt instanceof Date
          ? entity.uploadedAt.toISOString()
          : String(entity.uploadedAt || new Date().toISOString()),
      uploaderId: entity.uploaderId,
      dataClassification: entity.dataClassification as DataClassification,
      workspaceId: entity.workspaceId ?? undefined,
      aiProcessingAllowed: entity.aiProcessingAllowed,
      filePath: entity.filePath,
      storageBackend: (entity.storageBackend as StorageBackendType) || 'local',
      storageKey: entity.storageKey || entity.storedFileName,
      storageState: entity.storageState || 'COMMITTED',
    };
  }

  private async isWorkspaceCollaborator(
    workspaceId?: string,
    requesterId?: string,
  ): Promise<boolean> {
    if (!workspaceId || !requesterId || !this.projectMemberRepo) {
      return false;
    }
    const member = await this.projectMemberRepo.findOne({
      where: activeMembershipWhere({ projectId: workspaceId, userId: requesterId }),
    });
    return isMembershipActive(member);
  }

  private ensureUploadDirectory(): void {
    const desc = this.storage.describe();
    if (process.env.NODE_ENV === 'production' && !desc.durable) {
      this.logger.warn(
        `Artifact storage backend "${desc.backend}" is NOT durable across instance replacement. Attach S3-compatible storage (ARTIFACT_STORAGE_BACKEND=s3) or a persistent volume with UPLOAD_STORAGE_PERSISTENT=true.`,
      );
    }
  }

  /**
   * Sanitizes user-provided filename against path traversal and null-byte injection
   */
  sanitizeFilename(rawFilename: string): string {
    if (!rawFilename || typeof rawFilename !== 'string') {
      return 'unnamed_artifact.dat';
    }

    // Strip null bytes and control characters
    let clean = rawFilename.replace(/[\x00-\x1f\x80-\x9f]/g, '');

    // Normalize all Windows backslashes to forward slashes for cross-platform POSIX compatibility
    clean = clean.replace(/\\/g, '/');

    // Extract basename only, completely eliminating any directory traversal (../ or ..\)
    clean = path.posix.basename(clean);
    clean = path.win32.basename(clean);

    // Replace risky characters with underscores, keeping alphanumeric, periods, dashes, underscores
    clean = clean.replace(/[^a-zA-Z0-9._-]/g, '_');

    // Prevent hidden files (leading dot)
    if (clean.startsWith('.')) {
      clean = `artifact${clean}`;
    }

    return clean.slice(0, 180); // Cap length
  }

  /**
   * Validates file size, extension, and MIME type
   */
  validateFile(file: { originalname: string; size: number; mimetype: string }): void {
    if (!file) {
      throw new BadRequestException('No file payload received');
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new PayloadTooLargeException(
        `Artifact size exceeds maximum allowed limit of 50MB (received ${file.size} bytes)`,
      );
    }

    if (file.size === 0) {
      throw new BadRequestException('Cannot upload an empty file (0 bytes)');
    }

    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_FILE_EXTENSIONS.has(ext)) {
      throw new BadRequestException(
        `File extension "${ext}" is not supported. Allowed formats: ${Array.from(ALLOWED_FILE_EXTENSIONS).join(', ')}`,
      );
    }

    if (!file.mimetype || !ALLOWED_MIME_TYPES.has(file.mimetype.toLowerCase())) {
      throw new BadRequestException(
        `MIME type "${file.mimetype || 'missing'}" is not permitted for research artifacts`,
      );
    }
  }

  /**
   * Inspects file magic bytes and rejects executables/polyglots disguised with safe extensions.
   */
  validateMagicBytes(ext: string, buffer: Buffer): void {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('Cannot validate empty artifact buffer');
    }

    const head = buffer.subarray(0, 16);
    const asciiHead = head.toString('utf8');

    // Block Windows PE (MZ), Linux ELF, Mach-O, and shell scripts regardless of claimed extension
    if (
      (head[0] === 0x4d && head[1] === 0x5a) || // MZ executable
      (head[0] === 0x7f && head[1] === 0x45 && head[2] === 0x4c && head[3] === 0x46) || // \x7fELF
      asciiHead.startsWith('#!') ||
      /<script/i.test(asciiHead)
    ) {
      throw new BadRequestException(
        'Security policy violation: disguised executable or script payload rejected',
      );
    }

    if (ext === '.pdf' && !buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      throw new BadRequestException(
        'Invalid PDF signature: file header does not start with %PDF-',
      );
    }

    if (
      (ext === '.docx' || ext === '.xlsx') &&
      !(head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04)
    ) {
      throw new BadRequestException(
        `Invalid ${ext} signature: OOXML container header mismatch`,
      );
    }

    if (ext === '.json') {
      try {
        JSON.parse(buffer.toString('utf8'));
      } catch {
        throw new BadRequestException('Invalid JSON payload');
      }
    }
  }

  /**
   * Calculates cryptographic SHA-256 hash of buffer
   */
  calculateHash(buffer: Buffer): string {
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }

  /**
   * Persists an uploaded research artifact to secure disk storage
   */
  async saveArtifact(
    file: { originalname: string; buffer: Buffer; size: number; mimetype: string },
    uploaderId?: string,
    governance: ArtifactGovernanceOptions = {},
  ): Promise<UploadedArtifactMetadata> {
    this.validateFile(file);

    if (governance.workspaceId && uploaderId) {
      const allowed = await this.isWorkspaceCollaborator(governance.workspaceId, uploaderId);
      if (!allowed) {
        throw new ForbiddenException(
          'Access denied: you must be an accepted member of the target workspace to upload artifacts.',
        );
      }
    }

    const ext = path.extname(file.originalname).toLowerCase();
    this.validateMagicBytes(ext, file.buffer);

    const sanitizedName = this.sanitizeFilename(file.originalname);
    const id = randomUUID();
    const storedFileName = `${id}-${sanitizedName}`;
    const sha256Hash = this.calculateHash(file.buffer);
    const classification: DataClassification = governance.dataClassification || 'CONFIDENTIAL';
    const aiAllowed =
      classification === 'RESTRICTED' ? false : Boolean(governance.aiProcessingAllowed);

    // Stage and write object atomically via configured StorageProvider
    const putRes = await this.storage.putObject(
      storedFileName,
      file.buffer,
      file.mimetype || 'application/octet-stream',
    );

    const metadata: UploadedArtifactMetadata = {
      id,
      originalName: file.originalname,
      sanitizedName,
      storedFileName,
      mimeType: file.mimetype || 'application/pdf',
      sizeBytes: file.size,
      sha256Hash,
      uploadedAt: new Date().toISOString(),
      uploaderId: uploaderId || 'system-internal',
      dataClassification: classification,
      workspaceId: governance.workspaceId,
      aiProcessingAllowed: aiAllowed,
      filePath: putRes.locationRef,
      storageBackend: putRes.backend,
      storageKey: putRes.storageKey,
      storageState: 'COMMITTED',
    };

    if (this.artifactRepo) {
      try {
        const entity = this.artifactRepo.create({
          id,
          originalName: file.originalname,
          sanitizedName,
          storedFileName,
          mimeType: metadata.mimeType,
          sizeBytes: file.size,
          sha256Hash,
          uploaderId: metadata.uploaderId || 'system-internal',
          dataClassification: classification,
          workspaceId: governance.workspaceId || null,
          aiProcessingAllowed: aiAllowed,
          filePath: putRes.locationRef,
          storageBackend: putRes.backend,
          storageKey: putRes.storageKey,
          storageState: 'COMMITTED',
        });
        await this.artifactRepo.save(entity);
      } catch (dbErr) {
        // Compensating rollback prevents orphaned files when DB metadata persistence fails.
        await this.storage.deleteObject(putRes.storageKey).catch((cleanupErr: any) =>
          this.logger.warn(
            `Failed to roll back staged artifact object ${putRes.storageKey}: ${cleanupErr?.message}`,
          ),
        );
        throw dbErr;
      }
    }

    this.metadataStore.set(id, metadata);
    this.logger.log(`Artifact saved successfully [ID: ${id}] (${sanitizedName}, ${file.size} bytes, ${putRes.backend})`);

    // Trigger chunk ingestion asynchronously only when AI processing is permitted and uploaderId is valid UUID
    const isUuidOwner =
      typeof metadata.uploaderId === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(metadata.uploaderId);
    if (aiAllowed && isUuidOwner && this.documentParser) {
      const textCapable = new Set(['.csv', '.bib', '.tex', '.json', '.pdf']);
      if (textCapable.has(ext)) {
        const rawText = this.documentParser.extractReadableTextFromBuffer(file.buffer, ext);
        if (rawText.length >= 20) {
          this.documentParser
            .ingestDocumentChunks({
              documentId: id,
              ownerId: metadata.uploaderId!,
              workspaceId: governance.workspaceId,
              visibility: governance.workspaceId ? 'WORKSPACE' : 'PRIVATE',
              title: sanitizedName,
              rawText: rawText.slice(0, 200000),
            })
            .catch((err: any) =>
              this.logger.warn(`Async chunk ingestion degraded for artifact ${id}: ${err?.message}`),
            );
        }
      }
    }

    return metadata;
  }

  /**
   * Async PostgreSQL-backed artifact metadata lookup with workspace collaborator support
   */
  async getArtifactMetadataAsync(
    id: string,
    requesterId?: string,
    isAdmin = false,
    organizationId?: string,
  ): Promise<UploadedArtifactMetadata> {
    let meta: UploadedArtifactMetadata | undefined;
    if (this.artifactRepo) {
      const entity = await this.artifactRepo.findOne({ where: { id } });
      if (entity) {
        meta = this.toMetadata(entity);
      }
    }
    if (!meta) {
      meta = this.metadataStore.get(id);
    }
    if (
      !meta ||
      meta.storageState === 'PENDING_DELETE' ||
      meta.storageState === 'DELETED' ||
      meta.storageState === 'MISSING'
    ) {
      throw new NotFoundException(`Research artifact with ID "${id}" was not found`);
    }
    if (requesterId !== undefined && !isAdmin) {
      const isOwner = Boolean(requesterId) && meta.uploaderId === requesterId;
      const isCollaborator =
        !isOwner && (await this.isWorkspaceCollaborator(meta.workspaceId, requesterId));
      const isShared =
        !isOwner &&
        !isCollaborator &&
        Boolean(requesterId) &&
        this.sharingService
          ? await this.sharingService.canAccessResource(
              {
                id: requesterId,
                role: 'Researcher',
                organizationId,
              } as AuthenticatedUser,
              'upload_artifact',
              id,
            )
          : false;
      if (!isOwner && !isCollaborator && !isShared) {
        throw new ForbiddenException('Access denied: cannot access another scholar artifact');
      }
    }
    if (!(await this.storage.exists(this.resolveStorageKey(meta)))) {
      throw new NotFoundException(`Research artifact with ID "${id}" was not found`);
    }
    return meta;
  }

  /**
   * Async PostgreSQL-backed artifact listing scoped to caller ownership, active workspace membership, or active shares
   */
  async listArtifactsAsync(
    requesterId?: string,
    isAdmin = false,
    organizationId?: string,
  ): Promise<UploadedArtifactMetadata[]> {
    if (this.artifactRepo) {
      let rows: UploadArtifact[];
      if (!requesterId || isAdmin) {
        rows = await this.artifactRepo.find({ order: { uploadedAt: 'DESC' } });
      } else {
        const memberships = this.projectMemberRepo
          ? await this.projectMemberRepo.find({
              where: activeMembershipWhere({ userId: requesterId }),
            })
          : [];
        const wsIds = memberships
          .filter((m) => isMembershipActive(m))
          .map((m) => m.projectId);
        const sharedIds = this.sharingService
          ? await this.sharingService.listSharedResourceIds(
              { id: requesterId, organizationId },
              'upload_artifact',
            )
          : [];
        const whereClauses: any[] = [{ uploaderId: requesterId }];
        if (wsIds.length > 0) {
          whereClauses.push({ workspaceId: In(wsIds) });
        }
        if (sharedIds.length > 0) {
          whereClauses.push({ id: In(sharedIds) });
        }
        rows = await this.artifactRepo.find({
          where: whereClauses,
          order: { uploadedAt: 'DESC' },
        });
      }
      return rows
        .map((row) => ({
          ...this.toMetadata(row),
          filePath: undefined as any,
        }))
        .filter(
          (item) =>
            item.storageState !== 'PENDING_DELETE' &&
            item.storageState !== 'DELETED' &&
            item.storageState !== 'MISSING',
        );
    }
    return this.listArtifacts(requesterId, isAdmin);
  }

  /**
   * Retrieves artifact metadata by ID with optional owner/admin access check
   */
  getArtifactMetadata(id: string, requesterId?: string, isAdmin = false): UploadedArtifactMetadata {
    const meta = this.metadataStore.get(id);
    if (!meta) {
      throw new NotFoundException(`Research artifact with ID "${id}" was not found`);
    }
    if (requesterId !== undefined) {
      if (!isAdmin && (!requesterId || meta.uploaderId !== requesterId)) {
        throw new ForbiddenException('Access denied: cannot access another scholar artifact');
      }
    }
    if (
      meta.storageState === 'PENDING_DELETE' ||
      meta.storageState === 'DELETED' ||
      meta.storageState === 'MISSING'
    ) {
      throw new NotFoundException(`Research artifact with ID "${id}" was not found`);
    }
    return meta;
  }

  /**
   * Returns uploaded artifact records scoped to caller unless Admin
   */
  listArtifacts(requesterId?: string, isAdmin = false): UploadedArtifactMetadata[] {
    return Array.from(this.metadataStore.values())
      .filter(
        (item) =>
          item.storageState !== 'PENDING_DELETE' &&
          item.storageState !== 'DELETED' &&
          item.storageState !== 'MISSING',
      )
      .filter((item) => !requesterId || isAdmin || item.uploaderId === requesterId)
      .map((item) => ({
        ...item,
        filePath: undefined as any, // Do not expose absolute internal server filesystem paths in API listings
      }));
  }

  /**
   * Deletes an uploaded artifact safely:
   * 1. Marks DB metadata `PENDING_DELETE` FIRST so a DB failure never destroys the file.
   * 2. Deletes the stored object via StorageProvider.
   * 3. Deletes DB metadata row and cache entry.
   */
  async deleteArtifact(
    id: string,
    requesterId?: string,
    isAdmin = false,
  ): Promise<{ success: boolean; id: string }> {
    let meta: UploadedArtifactMetadata | undefined;
    if (this.artifactRepo) {
      const entity = await this.artifactRepo.findOne({ where: { id } });
      if (entity) {
        meta = this.toMetadata(entity);
      }
    }
    if (!meta) {
      meta = this.metadataStore.get(id);
    }
    if (!meta) {
      throw new NotFoundException(`Research artifact with ID "${id}" was not found`);
    }
    if (requesterId !== undefined && !isAdmin && meta.uploaderId !== requesterId) {
      throw new ForbiddenException(
        'Access denied: only the artifact owner or a SuperAdmin may delete this artifact',
      );
    }

    if (this.artifactRepo && typeof this.artifactRepo.update === 'function') {
      await this.artifactRepo.update({ id }, { storageState: 'PENDING_DELETE' });
    }

    await this.storage.deleteObject(this.resolveStorageKey(meta));

    if (this.artifactRepo) {
      await this.artifactRepo.delete({ id });
    }
    this.metadataStore.delete(id);
    this.logger.log(`Artifact removed [ID: ${id}]`);

    return { success: true, id };
  }

  /**
   * Collects metadata references for all artifacts owned by `ownerId` (read-only),
   * enabling GDPR erasure to commit DB deletions FIRST and unlink stored objects post-commit.
   */
  async listOwnedArtifactRefs(
    ownerId: string,
  ): Promise<Array<{ id: string; storageKey: string }>> {
    const ownedMap = new Map<string, string>();
    for (const item of this.metadataStore.values()) {
      if (item.uploaderId === ownerId) {
        ownedMap.set(item.id, this.resolveStorageKey(item));
      }
    }
    if (this.artifactRepo) {
      const dbOwned = await this.artifactRepo.find({ where: { uploaderId: ownerId } });
      for (const entity of dbOwned) {
        ownedMap.set(entity.id, entity.storageKey || entity.storedFileName);
      }
    }
    return Array.from(ownedMap.entries()).map(([id, storageKey]) => ({ id, storageKey }));
  }

  /**
   * Best-effort post-commit storage object cleanup for previously committed DB deletions.
   */
  async deleteStoredObjectsForRefs(
    refs: Array<{ id: string; storageKey: string }>,
  ): Promise<{ deletedCount: number; failedIds: string[]; deletedIds: string[] }> {
    const deletedIds: string[] = [];
    const failedIds: string[] = [];
    for (const ref of refs) {
      try {
        await this.storage.deleteObject(ref.storageKey);
        this.metadataStore.delete(ref.id);
        deletedIds.push(ref.id);
      } catch (err: any) {
        failedIds.push(ref.id);
        this.logger.warn(
          `Post-commit storage cleanup failed for artifact ${ref.id} (retryable): ${err?.message}`,
        );
      }
    }
    return { deletedCount: deletedIds.length, failedIds, deletedIds };
  }

  /**
   * Read-only consistency audit comparing DB `upload_artifacts` records against
   * live storage objects (never silently deletes or mutates files).
   */
  async reconcileStorage(options?: { verifyHashes?: boolean }): Promise<StorageReconciliationReport> {
    const desc = this.storage.describe();
    const dbRows: UploadedArtifactMetadata[] = this.artifactRepo
      ? (await this.artifactRepo.find()).map((r) => this.toMetadata(r))
      : Array.from(this.metadataStore.values());
    const storageKeys = await this.storage.listKeys();
    const storageKeySet = new Set(storageKeys);
    const dbKeySet = new Set<string>();

    const dbRowsMissingObject: StorageReconciliationReport['dbRowsMissingObject'] = [];
    const hashMismatches: StorageReconciliationReport['hashMismatches'] = [];

    for (const row of dbRows) {
      const key = this.resolveStorageKey(row);
      dbKeySet.add(key);
      const present = storageKeySet.has(key) || (await this.storage.exists(key));
      if (!present) {
        dbRowsMissingObject.push({
          id: row.id,
          storageKey: key,
          storageState: row.storageState || 'COMMITTED',
        });
      } else if (options?.verifyHashes) {
        const buf = await this.storage.getObjectBuffer(key);
        const actualHash = this.calculateHash(buf);
        if (actualHash !== row.sha256Hash) {
          hashMismatches.push({ id: row.id, storageKey: key });
        }
      }
    }

    const storageOrphansWithoutDbRow = storageKeys.filter((k) => !dbKeySet.has(k));

    return {
      backend: desc.backend,
      durable: desc.durable,
      checkedDbRecords: dbRows.length,
      checkedStorageKeys: storageKeys.length,
      dbRowsMissingObject,
      storageOrphansWithoutDbRow,
      hashMismatches,
    };
  }

  /**
   * Cascades erasure across all uploaded artifacts owned by a specific researcher
   */
  async deleteArtifactsByOwner(
    ownerId: string,
  ): Promise<{ deletedCount: number; deletedIds: string[] }> {
    const refs = await this.listOwnedArtifactRefs(ownerId);
    const deletedIds: string[] = [];

    for (const ref of refs) {
      await this.deleteArtifact(ref.id, ownerId, true);
      deletedIds.push(ref.id);
    }

    return { deletedCount: deletedIds.length, deletedIds };
  }
}
