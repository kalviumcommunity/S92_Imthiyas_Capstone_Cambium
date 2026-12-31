import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { UserPrivacyPreference } from './entities/user-privacy-preference.entity';
import {
  ConsentRecord,
  ConsentPurpose,
  ConsentAction,
} from './entities/consent-record.entity';
import {
  PrivacyRequest,
  PrivacyRequestStatus,
  PrivacyRequestType,
} from './entities/privacy-request.entity';
import {
  CreatePrivacyRequestDto,
  RecordConsentDto,
  UpdatePrivacyPreferencesDto,
} from './dto/privacy.dto';
import { User } from '../users/entities/user.entity';
import { Bookmark } from '../bookmarks/entities/bookmark.entity';
import { Notification } from '../notifications/entities/notification.entity';
import { GroupProject } from '../projects/entities/group-project.entity';
import { UploadService } from '../upload/upload.service';
import { RedisService } from '../../common/redis/redis.service';
import { MultiTierCacheService } from '../performance/multi-tier-cache.service';

export const CURRENT_PRIVACY_NOTICE_VERSION = 'v2026-11';

export interface EffectivePrivacyPreferences {
  userId: string;
  profilePublic: boolean;
  showInstitution: boolean;
  showPublications: boolean;
  allowSearch: boolean;
  aiProcessingConsent: boolean;
  optionalAnalyticsConsent: boolean;
  updatedAt: string;
}

@Injectable()
export class PrivacyService {
  private readonly logger = new Logger(PrivacyService.name);

  constructor(
    @InjectRepository(UserPrivacyPreference)
    private readonly prefRepo: Repository<UserPrivacyPreference>,
    @InjectRepository(ConsentRecord)
    private readonly consentRepo: Repository<ConsentRecord>,
    @InjectRepository(PrivacyRequest)
    private readonly requestRepo: Repository<PrivacyRequest>,
    @Optional()
    @InjectRepository(User)
    private readonly userRepo?: Repository<User>,
    @Optional()
    @InjectRepository(Bookmark)
    private readonly bookmarkRepo?: Repository<Bookmark>,
    @Optional()
    @InjectRepository(Notification)
    private readonly notificationRepo?: Repository<Notification>,
    @Optional()
    @InjectRepository(GroupProject)
    private readonly projectRepo?: Repository<GroupProject>,
    @Optional()
    private readonly uploadService?: UploadService,
    @Optional()
    private readonly redisService?: RedisService,
    @Optional()
    private readonly cacheService?: MultiTierCacheService,
    @Optional()
    private readonly dataSource?: DataSource,
  ) {}

  private async safeQueryRows(sql: string, params: any[]): Promise<any[]> {
    if (!this.dataSource?.isInitialized) return [];
    try {
      return await this.dataSource.query(sql, params);
    } catch {
      return [];
    }
  }

  private defaultPreferences(userId: string): EffectivePrivacyPreferences {
    return {
      userId,
      profilePublic: true,
      showInstitution: true,
      showPublications: false,
      allowSearch: true,
      aiProcessingConsent: false,
      optionalAnalyticsConsent: false,
      updatedAt: new Date().toISOString(),
    };
  }

  async getPreferences(userId: string): Promise<EffectivePrivacyPreferences> {
    const existing = await this.prefRepo.findOne({ where: { userId } });
    if (!existing) {
      return this.defaultPreferences(userId);
    }
    return {
      userId: existing.userId,
      profilePublic: existing.profilePublic,
      showInstitution: existing.showInstitution,
      showPublications: existing.showPublications,
      allowSearch: existing.allowSearch,
      aiProcessingConsent: existing.aiProcessingConsent,
      optionalAnalyticsConsent: existing.optionalAnalyticsConsent,
      updatedAt: existing.updatedAt?.toISOString?.() || new Date().toISOString(),
    };
  }

  async hasAiProcessingConsent(userId?: string): Promise<boolean> {
    if (!userId) return false;
    const prefs = await this.prefRepo.findOne({ where: { userId } });
    return Boolean(prefs?.aiProcessingConsent);
  }

  async updatePreferences(
    userId: string,
    dto: UpdatePrivacyPreferencesDto,
  ): Promise<EffectivePrivacyPreferences> {
    let record = await this.prefRepo.findOne({ where: { userId } });
    const previousAiConsent = record?.aiProcessingConsent ?? false;
    const previousAnalyticsConsent = record?.optionalAnalyticsConsent ?? false;

    if (!record) {
      record = this.prefRepo.create({
        userId,
        profilePublic: dto.profilePublic ?? true,
        showInstitution: dto.showInstitution ?? true,
        showPublications: dto.showPublications ?? false,
        allowSearch: dto.allowSearch ?? true,
        aiProcessingConsent: dto.aiProcessingConsent ?? false,
        optionalAnalyticsConsent: dto.optionalAnalyticsConsent ?? false,
      });
    } else {
      if (dto.profilePublic !== undefined) record.profilePublic = dto.profilePublic;
      if (dto.showInstitution !== undefined) record.showInstitution = dto.showInstitution;
      if (dto.showPublications !== undefined) record.showPublications = dto.showPublications;
      if (dto.allowSearch !== undefined) record.allowSearch = dto.allowSearch;
      if (dto.aiProcessingConsent !== undefined) {
        record.aiProcessingConsent = dto.aiProcessingConsent;
      }
      if (dto.optionalAnalyticsConsent !== undefined) {
        record.optionalAnalyticsConsent = dto.optionalAnalyticsConsent;
      }
    }

    const saved = await this.prefRepo.save(record);
    const noticeVersion = dto.noticeVersion || CURRENT_PRIVACY_NOTICE_VERSION;
    const sourceInterface = dto.sourceInterface || 'settings_privacy';

    if (
      dto.aiProcessingConsent !== undefined &&
      dto.aiProcessingConsent !== previousAiConsent
    ) {
      await this.recordConsent(userId, {
        purpose: ConsentPurpose.AI_RESEARCH_ASSISTANT,
        action: dto.aiProcessingConsent ? ConsentAction.GRANTED : ConsentAction.WITHDRAWN,
        noticeVersion,
        sourceInterface,
      });
    }

    if (
      dto.optionalAnalyticsConsent !== undefined &&
      dto.optionalAnalyticsConsent !== previousAnalyticsConsent
    ) {
      await this.recordConsent(userId, {
        purpose: ConsentPurpose.OPTIONAL_ANALYTICS,
        action: dto.optionalAnalyticsConsent ? ConsentAction.GRANTED : ConsentAction.WITHDRAWN,
        noticeVersion,
        sourceInterface,
      });
    }

    return {
      userId: saved.userId,
      profilePublic: saved.profilePublic,
      showInstitution: saved.showInstitution,
      showPublications: saved.showPublications,
      allowSearch: saved.allowSearch,
      aiProcessingConsent: saved.aiProcessingConsent,
      optionalAnalyticsConsent: saved.optionalAnalyticsConsent,
      updatedAt: saved.updatedAt?.toISOString?.() || new Date().toISOString(),
    };
  }

  /**
   * Append-only consent ledger: inserts new historical record rather than mutating prior evidence.
   */
  async recordConsent(userId: string, dto: RecordConsentDto): Promise<ConsentRecord> {
    const entry = this.consentRepo.create({
      userId,
      purpose: dto.purpose,
      action: dto.action,
      noticeVersion: dto.noticeVersion || CURRENT_PRIVACY_NOTICE_VERSION,
      noticeLanguage: dto.noticeLanguage || 'en',
      sourceInterface: dto.sourceInterface || 'settings_privacy',
    });

    const saved = await this.consentRepo.save(entry);

    if (
      dto.purpose === ConsentPurpose.AI_RESEARCH_ASSISTANT ||
      dto.purpose === ConsentPurpose.OPTIONAL_ANALYTICS
    ) {
      let pref = await this.prefRepo.findOne({ where: { userId } });
      if (!pref) {
        pref = this.prefRepo.create({
          userId,
          profilePublic: true,
          showInstitution: true,
          showPublications: false,
          allowSearch: true,
          aiProcessingConsent:
            dto.purpose === ConsentPurpose.AI_RESEARCH_ASSISTANT
              ? dto.action === ConsentAction.GRANTED
              : false,
          optionalAnalyticsConsent:
            dto.purpose === ConsentPurpose.OPTIONAL_ANALYTICS
              ? dto.action === ConsentAction.GRANTED
              : false,
        });
      } else {
        if (dto.purpose === ConsentPurpose.AI_RESEARCH_ASSISTANT) {
          pref.aiProcessingConsent = dto.action === ConsentAction.GRANTED;
        } else {
          pref.optionalAnalyticsConsent = dto.action === ConsentAction.GRANTED;
        }
      }
      await this.prefRepo.save(pref);
    }

    return saved;
  }

  async listConsents(userId: string): Promise<ConsentRecord[]> {
    return this.consentRepo.find({
      where: { userId },
      order: { recordedAt: 'DESC' },
      take: 100,
    });
  }

  async submitRequest(userId: string, dto: CreatePrivacyRequestDto): Promise<PrivacyRequest> {
    const sanitizedDetails = dto.details ? dto.details.trim().slice(0, 1000) : null;
    const reqEntity = this.requestRepo.create({
      userId,
      requestType: dto.requestType,
      status: PrivacyRequestStatus.IDENTITY_VERIFIED,
      details: sanitizedDetails,
      resolutionSummary: null,
      retentionExceptionReason: null,
    });
    const saved = await this.requestRepo.save(reqEntity);
    this.logger.log(`Privacy request [${saved.id}] (${dto.requestType}) logged for actor ${userId}`);
    return saved;
  }

  async listRequests(userId: string): Promise<PrivacyRequest[]> {
    return this.requestRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }

  /**
   * Produces a strictly caller-scoped personal export excluding secrets and third-party data.
   */
  async exportPersonalData(userId: string) {
    const user = this.userRepo ? await this.userRepo.findOne({ where: { id: userId } }) : null;
    if (this.userRepo && !user) {
      throw new NotFoundException('Authenticated user record not found for export');
    }

    const safeAccount = user
      ? {
          id: user.id,
          username: user.username,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          institution: user.institution || null,
          organizationId: user.organizationId || null,
          departmentId: user.departmentId || null,
          createdAt: user.createdAt,
        }
      : { id: userId };

    const preferences = await this.getPreferences(userId);
    const consentHistory = await this.listConsents(userId);

    const bookmarks = this.bookmarkRepo
      ? await this.bookmarkRepo.find({ where: { userId } })
      : [];

    const ownedWorkspaces = this.projectRepo
      ? (await this.projectRepo.find({ where: { ownerId: userId } })).map((p) => ({
          id: p.id,
          title: p.title,
          visibility: p.visibility,
          status: p.status,
          linkedDois: p.linkedDois,
          createdAt: p.createdAt,
        }))
      : [];

    const ownedArtifacts = this.uploadService
      ? await this.uploadService.listArtifactsAsync(userId, false)
      : [];

    const [
      aiConversations,
      aiMessages,
      documentChunks,
      notifications,
      connections,
      contributions,
      chatMessages,
    ] = await Promise.all([
      this.safeQueryRows(
        `SELECT id, title, persona, created_at FROM ai_conversations WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200`,
        [userId],
      ),
      this.safeQueryRows(
        `SELECT m.id, m.conversation_id, m.role, m.content, m.created_at
         FROM ai_messages m
         INNER JOIN ai_conversations c ON c.id = m.conversation_id
         WHERE c.user_id = $1
         ORDER BY m.created_at DESC LIMIT 500`,
        [userId],
      ),
      this.safeQueryRows(
        `SELECT id, document_id, title, section_header, chunk_index, visibility, created_at
         FROM document_chunks WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 500`,
        [userId],
      ),
      typeof this.notificationRepo?.find === 'function'
        ? this.notificationRepo.find({ where: { userId }, take: 200 })
        : Promise.resolve([]),
      this.safeQueryRows(
        `SELECT id, requester_id, addressee_id, status, created_at FROM scholar_connections WHERE requester_id = $1 OR addressee_id = $1 LIMIT 200`,
        [userId],
      ),
      this.safeQueryRows(
        `SELECT id, title, event_type, external_id, occurred_at FROM research_contributions WHERE actor_id = $1 ORDER BY occurred_at DESC LIMIT 200`,
        [userId],
      ),
      this.safeQueryRows(
        `SELECT id, room_id, content, created_at FROM chat_messages WHERE sender_id = $1 ORDER BY created_at DESC LIMIT 500`,
        [userId],
      ),
    ]);

    const exportRequest = await this.requestRepo.save(
      this.requestRepo.create({
        userId,
        requestType: PrivacyRequestType.EXPORT,
        status: PrivacyRequestStatus.COMPLETED,
        resolutionSummary: 'Caller-scoped personal archive generated (secrets & peer data excluded).',
      }),
    );

    return {
      schemaVersion: 'cambium-privacy-export-v1',
      exportRequestId: exportRequest.id,
      exportedAt: new Date().toISOString(),
      noticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
      scopeDisclosure:
        'Includes strictly caller-owned account, preference, consent, bookmark, workspace metadata, uploaded artifacts, AI conversations/chunks, notifications, connections, contributions, and chat messages. Secrets and third-party collaborator data are excluded.',
      account: safeAccount,
      privacyPreferences: preferences,
      consentHistory,
      bookmarks,
      ownedWorkspaces,
      ownedArtifacts,
      aiConversations,
      aiMessages,
      documentChunks,
      notifications,
      connections,
      contributions,
      chatMessages,
    };
  }

  /**
   * Executes caller account and owned artifact erasure with honest audit/backup retention disclosure.
   */
  async executeAccountErasure(
    userId: string,
    confirmationText: string,
    reason?: string,
    tokenJti?: string,
  ) {
    if ((confirmationText || '').trim().toUpperCase() !== 'DELETE') {
      throw new BadRequestException('Explicit confirmation text "DELETE" is required for erasure');
    }

    const request = await this.requestRepo.save(
      this.requestRepo.create({
        userId,
        requestType: PrivacyRequestType.ERASURE,
        status: PrivacyRequestStatus.DELETION_IN_PROGRESS,
        details: reason ? reason.trim().slice(0, 500) : 'User-initiated account erasure',
      }),
    );

    // Capture owned artifact refs inside the DB tx via DELETE ... RETURNING (prevents TOCTOU race
    // with concurrent uploads). Stored objects are deleted strictly AFTER the DB tx commits.
    let ownedArtifactRefs: Array<{ id: string; storageKey: string }> = [];

    let accountDeleted = false;

    const executeDbErasure = async (manager?: any) => {
      if (manager) {
        const execIfTableExists = async (tableName: string, sql: string, params: any[]) => {
          const check = await manager.query(`SELECT to_regclass($1) AS reg`, [`public.${tableName}`]);
          if (check?.[0]?.reg) {
            return manager.query(sql, params);
          }
          return null;
        };
        await execIfTableExists(
          'ai_messages',
          `DELETE FROM ai_messages WHERE conversation_id IN (SELECT id FROM ai_conversations WHERE user_id = $1)`,
          [userId],
        );
        await execIfTableExists(
          'ai_conversations',
          `DELETE FROM ai_conversations WHERE user_id = $1`,
          [userId],
        );
        await execIfTableExists(
          'document_chunks',
          `DELETE FROM document_chunks WHERE owner_id = $1`,
          [userId],
        );
        await execIfTableExists(
          'scholar_connections',
          `DELETE FROM scholar_connections WHERE requester_id = $1 OR addressee_id = $1`,
          [userId],
        );
        await execIfTableExists(
          'research_contributions',
          `DELETE FROM research_contributions WHERE actor_id = $1`,
          [userId],
        );
        await execIfTableExists(
          'chat_messages',
          `DELETE FROM chat_messages WHERE sender_id = $1`,
          [userId],
        );
        const deletedRes = await execIfTableExists(
          'upload_artifacts',
          `DELETE FROM upload_artifacts WHERE uploader_id = $1 RETURNING id, COALESCE(storage_key, stored_file_name) AS storage_key`,
          [userId],
        );
        const deletedRows = Array.isArray(deletedRes)
          ? Array.isArray(deletedRes[0])
            ? deletedRes[0]
            : deletedRes
          : [];
        ownedArtifactRefs = deletedRows
          .filter((r: any) => r?.id && r?.storage_key)
          .map((r: any) => ({ id: r.id, storageKey: r.storage_key }));
      } else if (
        this.uploadService &&
        typeof this.uploadService.listOwnedArtifactRefs === 'function'
      ) {
        ownedArtifactRefs = await this.uploadService.listOwnedArtifactRefs(userId);
      }

      const bmRepo = manager ? manager.getRepository(Bookmark) : this.bookmarkRepo;
      const notifRepo = manager ? manager.getRepository(Notification) : this.notificationRepo;
      const pRepo = manager ? manager.getRepository(UserPrivacyPreference) : this.prefRepo;
      const uRepo = manager ? manager.getRepository(User) : this.userRepo;

      if (bmRepo) {
        await bmRepo.delete({ userId });
      }
      if (notifRepo) {
        await notifRepo.delete({ userId });
      }
      await pRepo.delete({ userId });

      if (uRepo) {
        const targetUser = await uRepo.findOne({ where: { id: userId } });
        if (targetUser) {
          await uRepo.remove(targetUser);
          accountDeleted = true;
        }
      }
    };

    if (this.dataSource?.isInitialized) {
      await this.dataSource.transaction(executeDbErasure);
    } else {
      await executeDbErasure();
    }

    // Delete stored objects strictly AFTER DB commit (surface any failures explicitly for retry).
    const artifactCleanup = this.uploadService
      ? typeof this.uploadService.deleteStoredObjectsForRefs === 'function'
        ? await this.uploadService.deleteStoredObjectsForRefs(ownedArtifactRefs)
        : await this.uploadService.deleteArtifactsByOwner(userId)
      : { deletedCount: 0, deletedIds: [], failedIds: [] as string[] };
    const failedArtifactCleanupIds: string[] = Array.isArray((artifactCleanup as any).failedIds)
      ? (artifactCleanup as any).failedIds
      : [];

    if (tokenJti && this.redisService) {
      await this.redisService.blacklistJti(tokenJti, 86400).catch(() => {});
    }
    if (this.cacheService) {
      await this.cacheService.invalidateByPrefix(`user:${userId}`).catch(() => {});
    }

    const retentionException =
      'Immutable cryptographic security audit_logs entries and scheduled PostgreSQL disaster-recovery backups are retained only under applicable security/backup retention windows and cannot be rewritten synchronously.';

    request.status = PrivacyRequestStatus.PARTIALLY_COMPLETED;
    request.resolutionSummary =
      `Account removed (${accountDeleted}), uploaded artifacts deleted (${artifactCleanup.deletedCount})` +
      (failedArtifactCleanupIds.length > 0
        ? `, pending retry cleanup (${failedArtifactCleanupIds.length})`
        : '') +
      `, active preferences/bookmarks cleared.`;
    request.retentionExceptionReason = retentionException;
    const finalized = await this.requestRepo.save(request);

    return {
      success: failedArtifactCleanupIds.length === 0,
      requestId: finalized.id,
      status: finalized.status,
      accountDeleted,
      deletedArtifactsCount: artifactCleanup.deletedCount,
      deletedArtifactIds: artifactCleanup.deletedIds,
      failedArtifactCleanupIds,
      retentionExceptionReason: finalized.retentionExceptionReason,
      completedAt: new Date().toISOString(),
    };
  }
}
