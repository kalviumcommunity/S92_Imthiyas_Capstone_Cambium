import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
  Optional,
  Inject,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { DataSource } from 'typeorm';
import { createHash } from 'crypto';
import { AuditLog, AuditAction } from '../../database/entities/audit-log.entity';
import {
  AUDIT_CHAIN_LOCK_ID,
  AUDIT_GENESIS_HASH,
  AUDIT_HASH_VERSION_V2,
  canonicalizeJson,
  computeAuditHashV2,
  extractAuditEntityName,
} from '../../modules/audit/audit-hash.util';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    @Optional()
    @Inject(DataSource)
    private readonly dataSource?: DataSource,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const http = context.switchToHttp();
    const req = http.getRequest();
    const method = req.method;

    // Only audit mutating state transitions
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      return next.handle();
    }

    const path = req.originalUrl || req.url;
    const pathOnly = String(path || '').split('?')[0];
    // Skip health checks, auth login/refresh, and testing endpoints (anchored path prefixes only)
    if (
      /^\/(?:api\/(?:v\d+\/)?)?auth(?:\/|$)/i.test(pathOnly) ||
      /^\/(?:api\/(?:v\d+\/)?)?health(?:\/|$)/i.test(pathOnly) ||
      /^\/(?:api\/(?:v\d+\/)?)?ai-test(?:\/|$)/i.test(pathOnly)
    ) {
      return next.handle();
    }

    const user = req.user;
    const rawBody = req.body && typeof req.body === 'object' ? req.body : {};
    const REDACTED_KEYS = new Set([
      'password',
      'passwordHash',
      'refreshToken',
      'token',
      'secret',
      'apiKey',
      'documentSnippet',
      'messages',
      'content',
      'abstract',
      'text',
      'comment',
      'details',
      'email',
      'phone',
      'address',
    ]);
    const safeKeys: string[] = [];
    let redactedFieldCount = 0;
    for (const key of Object.keys(rawBody)) {
      if (REDACTED_KEYS.has(key)) {
        redactedFieldCount++;
      } else {
        safeKeys.push(key);
      }
    }
    const body = {
      id: rawBody.id,
      fieldKeys: safeKeys.slice(0, 20),
      redactedFieldCount,
      payloadSha256: createHash('sha256').update(canonicalizeJson(rawBody), 'utf8').digest('hex'),
    };

    return next.handle().pipe(
      tap({
        next: async (resData) => {
          try {
            await this.recordAuditReceipt({
              method,
              path,
              userId: user?.id,
              organizationId: user?.organizationId ?? null,
              payload: body,
              responseData: resData,
            });
          } catch (err: any) {
            this.logger.error(`Failed to write cryptographic audit receipt: ${err.message}`);
          }
        },
      }),
    );
  }

  private async recordAuditReceipt(info: {
    method: string;
    path: string;
    userId?: string;
    organizationId?: string | null;
    payload: any;
    responseData: any;
  }) {
    if (!this.dataSource || !this.dataSource.isInitialized) return;

    const auditRepo = this.dataSource.getRepository(AuditLog);

    const appendEntry = async (repo: typeof auditRepo) => {
      const latestRecord = await repo.findOne({
        order: { chainSeq: 'DESC' as any, createdAt: 'DESC', id: 'DESC' },
      });

      const previousHash = latestRecord?.currentHash || AUDIT_GENESIS_HASH;

      let action: AuditAction = 'UPDATE';
      if (info.method === 'POST') action = 'CREATE';
      if (info.method === 'DELETE') action = 'DELETE';

      const entityName = extractAuditEntityName(info.path);
      const responseId = info.responseData?.data?.id ?? info.responseData?.id ?? null;
      const entityId = String(
        responseId ??
          info.payload?.id ??
          info.path.split('?')[0].split('/').pop() ??
          'unknown-entity',
      )
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .slice(0, 100);

      const timestamp = new Date();
      const timestampIso = timestamp.toISOString();
      const storedPayload = {
        path: info.path,
        method: info.method,
        sample: info.payload,
        responseId: responseId !== null ? String(responseId) : null,
      };

      const currentHash = computeAuditHashV2({
        previousHash,
        timestampIso,
        action,
        entityName,
        entityId,
        userId: info.userId ?? null,
        organizationId: info.organizationId ?? null,
        payload: storedPayload,
      });

      const auditEntry = repo.create({
        entityName,
        entityId,
        action,
        userId: info.userId ?? null,
        organizationId: info.organizationId ?? null,
        hashVersion: AUDIT_HASH_VERSION_V2,
        payload: storedPayload,
        previousHash,
        currentHash,
        createdAt: timestamp,
      });

      await repo.save(auditEntry);
      this.logger.debug(
        ` Immutable SHA-256 v2 receipt recorded: [${currentHash.slice(0, 12)}...] for ${action} on ${entityName}`,
      );
    };

    if (typeof this.dataSource.transaction === 'function') {
      await this.dataSource.transaction(async (manager) => {
        if (typeof manager.query === 'function') {
          await manager.query(`SELECT pg_advisory_xact_lock(${AUDIT_CHAIN_LOCK_ID})`);
        }
        await appendEntry(manager.getRepository(AuditLog));
      });
      return;
    }

    await appendEntry(auditRepo);
  }
}
