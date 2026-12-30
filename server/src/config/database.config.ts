import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';

const localEnv = path.resolve(process.cwd(), '.env');
const parentEnv = path.resolve(process.cwd(), '..', '.env');
if (fs.existsSync(localEnv)) {
  dotenv.config({ path: localEnv });
} else if (fs.existsSync(parentEnv)) {
  dotenv.config({ path: parentEnv });
} else {
  dotenv.config();
}

import { User } from '../modules/users/entities/user.entity';
import { AuthVerificationOtp } from '../modules/auth/entities/auth-verification-otp.entity';
import { ResearchInterest } from '../modules/users/entities/research-interest.entity';
import { ResearchOpportunity } from '../modules/opportunities/entities/research-opportunity.entity';
import { Tag } from '../modules/opportunities/entities/tag.entity';
import { Bookmark } from '../modules/bookmarks/entities/bookmark.entity';
import { SavedSearch } from '../modules/bookmarks/entities/saved-search.entity';
import { Notification } from '../modules/notifications/entities/notification.entity';
import { NotificationPreference } from '../modules/notifications/entities/notification-preference.entity';
import { OutboxEvent } from '../database/entities/outbox-event.entity';
import { AuditLog } from '../database/entities/audit-log.entity';
import { AcademicPost } from '../modules/community/entities/academic-post.entity';
import { Comment } from '../modules/community/entities/comment.entity';
import { CommunityReport } from '../modules/community/entities/community-report.entity';
import { PostReaction } from '../modules/community/entities/post-reaction.entity';
import { ScholarConnection } from '../modules/connections/entities/scholar-connection.entity';
import { ScholarFollow } from '../modules/connections/entities/scholar-follow.entity';
import { GroupProject } from '../modules/projects/entities/group-project.entity';
import { ProjectMember } from '../modules/projects/entities/project-member.entity';
import { ProjectActivityLog } from '../modules/projects/entities/project-activity-log.entity';
import { WorkspaceComment } from '../modules/projects/entities/workspace-comment.entity';
import { WorkspaceDocument } from '../modules/projects/entities/workspace-document.entity';
import { WorkspaceDocumentRevision } from '../modules/projects/entities/workspace-document-revision.entity';
import { UploadArtifact } from '../modules/upload/entities/upload-artifact.entity';
import { ResearchContribution } from '../modules/contributions/entities/research-contribution.entity';
import { ChatMessage } from '../modules/chat/entities/chat-message.entity';
import { BackgroundJob } from '../database/entities/background-job.entity';
import { Organization } from '../modules/institution/entities/organization.entity';
import { Department } from '../modules/institution/entities/department.entity';
import { Proposal } from '../modules/institution/entities/proposal.entity';
import { ProposalRevision } from '../modules/institution/entities/proposal-revision.entity';
import { ProposalReview } from '../modules/institution/entities/proposal-review.entity';
import { FundingAccount } from '../modules/institution/entities/funding-account.entity';
import { BudgetLineItem } from '../modules/institution/entities/budget-line-item.entity';
import { ExpenseRequest } from '../modules/institution/entities/expense-request.entity';
import { ProjectMilestone } from '../modules/institution/entities/project-milestone.entity';
import { ProjectRisk } from '../modules/institution/entities/project-risk.entity';
import { ComplianceProtocol } from '../modules/institution/entities/compliance-protocol.entity';
import { InstitutionMembership } from '../modules/institution/entities/institution-membership.entity';
import { Subscription } from '../modules/billing/entities/subscription.entity';
import { Invoice } from '../modules/billing/entities/invoice.entity';
import { CreditTransaction } from '../modules/billing/entities/credit-transaction.entity';
import { UserPrivacyPreference } from '../modules/privacy/entities/user-privacy-preference.entity';
import { ConsentRecord } from '../modules/privacy/entities/consent-record.entity';
import { PrivacyRequest } from '../modules/privacy/entities/privacy-request.entity';
import { DocumentChunk } from '../modules/ai/entities/document-chunk.entity';
import { AiConversation } from '../modules/ai/entities/ai-conversation.entity';
import { AiMessage } from '../modules/ai/entities/ai-message.entity';
import { AiRequestTelemetry } from '../modules/ai/entities/ai-request-telemetry.entity';
import { AnalyticsEvent } from '../modules/analytics/entities/analytics-event.entity';
import { AiTelemetryEvent } from '../modules/analytics/entities/ai-telemetry-event.entity';
import { ClientErrorEvent } from '../modules/analytics/entities/client-error-event.entity';

export const getDatabaseConfig = (): TypeOrmModuleOptions => {
  const isProd = process.env.NODE_ENV === 'production';

  let masterHost = process.env.POSTGRES_HOST || 'localhost';
  const defaultPort = parseInt(process.env.POSTGRES_PORT || '5432', 10);
  const pgbouncerPort = process.env.POSTGRES_PGBOUNCER_PORT
    ? parseInt(process.env.POSTGRES_PGBOUNCER_PORT, 10)
    : undefined;
  let port = pgbouncerPort || defaultPort;

  let username = process.env.POSTGRES_USER || 'postgres';
  let password = process.env.POSTGRES_PASSWORD || 'postgres';
  let database = process.env.POSTGRES_DB || 'cambium';

  // Support unified DATABASE_URL connection strings (AWS RDS / Supabase / Neon / Cloud SQL)
  if (process.env.DATABASE_URL) {
    try {
      const parsed = new URL(process.env.DATABASE_URL);
      if (parsed.hostname) masterHost = parsed.hostname;
      if (parsed.port && !pgbouncerPort) port = parseInt(parsed.port, 10);
      if (parsed.username) username = decodeURIComponent(parsed.username);
      if (parsed.password) password = decodeURIComponent(parsed.password);
      if (parsed.pathname && parsed.pathname.length > 1) {
        database = parsed.pathname.replace(/^\//, '');
      }
    } catch {
      // Fallback to individual parameters
    }
  }

  // Read Replicas Configuration (High-Throughput Analytics & Query Routing)
  const replicaHost = process.env.POSTGRES_REPLICA_HOST;
  const replicaPort = parseInt(process.env.POSTGRES_REPLICA_PORT || String(port), 10);

  // SSL Configuration for Managed Production Databases (supports custom CA pinning)
  const isSsl =
    process.env.DB_SSL === 'true' ||
    (isProd &&
      process.env.DB_SSL !== 'false' &&
      masterHost !== 'localhost' &&
      masterHost !== '127.0.0.1');
  const sslCa = process.env.DB_SSL_CA?.trim()
    ? process.env.DB_SSL_CA.replace(/\\n/g, '\n')
    : undefined;
  const rejectUnauthorized =
    process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true'
      ? true
      : process.env.DB_SSL_REJECT_UNAUTHORIZED === 'false'
        ? false
        : Boolean(sslCa);
  const sslOption = isSsl ? { rejectUnauthorized, ...(sslCa ? { ca: sslCa } : {}) } : false;

  const entities = [
    User,
    AuthVerificationOtp,
    ResearchInterest,
    ResearchOpportunity,
    Tag,
    Bookmark,
    SavedSearch,
    Notification,
    NotificationPreference,
    OutboxEvent,
    AuditLog,
    AcademicPost,
    Comment,
    CommunityReport,
    PostReaction,
    ScholarConnection,
    ScholarFollow,
    GroupProject,
    ProjectMember,
    ProjectActivityLog,
    WorkspaceComment,
    WorkspaceDocument,
    WorkspaceDocumentRevision,
    UploadArtifact,
    ResearchContribution,
    ChatMessage,
    BackgroundJob,
    Organization,
    Department,
    Proposal,
    ProposalRevision,
    ProposalReview,
    FundingAccount,
    BudgetLineItem,
    ExpenseRequest,
    ProjectMilestone,
    ProjectRisk,
    ComplianceProtocol,
    InstitutionMembership,
    Subscription,
    Invoice,
    CreditTransaction,
    UserPrivacyPreference,
    ConsentRecord,
    PrivacyRequest,
    DocumentChunk,
    AiConversation,
    AiMessage,
    AiRequestTelemetry,
    AnalyticsEvent,
    AiTelemetryEvent,
    ClientErrorEvent,
  ];

  // Connection pool & query timeout sizing (safe for managed free-tier PG / PgBouncer)
  const poolExtra: Record<string, any> = {
    max: parseInt(process.env.DB_POOL_MAX || '20', 10),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
    statement_timeout: parseInt(process.env.DB_STATEMENT_TIMEOUT_MS || '15000', 10),
  };
  if (isSsl) {
    poolExtra.ssl = sslOption;
  }

  const dbLogging: boolean | ('error' | 'warn' | 'migration' | 'schema')[] =
    process.env.DB_LOGGING === 'true'
      ? true
      : (!isProd ? ['error', 'warn', 'migration', 'schema'] : false);

  const shouldSynchronize = !isProd && process.env.DB_SYNCHRONIZE === 'true';

  // Master-Replica splitting when replica host is configured
  if (replicaHost && replicaHost !== masterHost) {
    return {
      type: 'postgres',
      replication: {
        master: {
          host: masterHost,
          port,
          username,
          password,
          database,
          ssl: isSsl ? sslOption : undefined,
        },
        slaves: [
          {
            host: replicaHost,
            port: replicaPort,
            username: process.env.POSTGRES_REPLICA_USER || username,
            password: process.env.POSTGRES_REPLICA_PASSWORD || password,
            database,
            ssl: isSsl ? sslOption : undefined,
          },
        ],
      },
      entities,
      autoLoadEntities: true,
      synchronize: false,
      logging: dbLogging,
      extra: poolExtra,
      retryAttempts: 3,
      retryDelay: 1000,
      ssl: isSsl ? sslOption : undefined,
    };
  }

  // Single-node Master default with PgBouncer connection pooling
  return {
    type: 'postgres',
    host: masterHost,
    port,
    username,
    password,
    database,
    entities,
    autoLoadEntities: true,
    synchronize: shouldSynchronize,
    logging: dbLogging,
    extra: poolExtra,
    retryAttempts: 2,
    retryDelay: 1000,
    ssl: isSsl ? sslOption : undefined,
  };
};
