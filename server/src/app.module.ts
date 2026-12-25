import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { getDatabaseConfig } from './config/database.config';
import { AppController } from './app.controller';
import { UsersModule } from './modules/users/users.module';
import { AuthModule } from './modules/auth/auth.module';
import { OpportunitiesModule } from './modules/opportunities/opportunities.module';
import { BookmarksModule } from './modules/bookmarks/bookmarks.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { RelationshipsModule } from './modules/relationships/relationships.module';
import { RedisModule } from './common/redis/redis.module';
import { ChatModule } from './modules/chat/chat.module';
import { EventsModule } from './modules/events/events.module';
import { OutboxModule } from './common/outbox/outbox.module';
import { AssistantModule } from './modules/assistant/assistant.module';
import { EmailModule } from './modules/email/email.module';
import { QueuesModule } from './common/queues/queues.module';
import { IngestionModule } from './modules/ingestion/ingestion.module';
import { UploadModule } from './modules/upload/upload.module';
import { TelemetryModule } from './common/telemetry/telemetry.module';
import { CommunityModule } from './modules/community/community.module';
import { ConnectionsModule } from './modules/connections/connections.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { AuditModule } from './modules/audit/audit.module';
import { ContributionsModule } from './modules/contributions/contributions.module';
import { BillingModule } from './modules/billing/billing.module';
import { NetworkModule } from './modules/network/network.module';
import { ResilienceModule } from './common/resilience/resilience.module';
import { PerformanceModule } from './modules/performance/performance.module';
import { InstitutionModule } from './modules/institution/institution.module';
import { PrivacyModule } from './modules/privacy/privacy.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { PeerReviewModule } from './modules/peer-review/peer-review.module';
import { SharingModule } from './modules/sharing/sharing.module';
import { SearchModule } from './modules/search/search.module';
import { TelemetryInterceptor } from './common/telemetry/telemetry.interceptor';
import { IdempotencyInterceptor } from './common/interceptors/idempotency.interceptor';
import { AuditInterceptor } from './common/interceptors/audit.interceptor';
import { EtagInterceptor } from './modules/network/etag.interceptor';
import { GracefulDegradationInterceptor } from './common/resilience/graceful-degradation.interceptor';
import { RequestTimeoutInterceptor } from './common/interceptors/request-timeout.interceptor';
import { RlsContextInterceptor } from './database/rls-context.interceptor';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { NetworkRateLimiterGuard } from './modules/network/network-rate-limiter.guard';

import { DatabaseDiagnosticService } from './database/database-diagnostic.service';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => getDatabaseConfig(),
    }),
    RedisModule,
    QueuesModule,
    UsersModule,
    AuthModule,
    OpportunitiesModule,
    BookmarksModule,
    NotificationsModule,
    RelationshipsModule,
    ChatModule,
    EventsModule,
    OutboxModule,
    AssistantModule,
    EmailModule,
    IngestionModule,
    UploadModule,
    TelemetryModule,
    CommunityModule,
    ConnectionsModule,
    ProjectsModule,
    AuditModule,
    ContributionsModule,
    BillingModule,
    NetworkModule,
    ResilienceModule,
    PerformanceModule,
    InstitutionModule,
    PrivacyModule,
    AnalyticsModule,
    PeerReviewModule,
    SharingModule,
    SearchModule,
  ],
  controllers: [AppController],
  providers: [
    DatabaseDiagnosticService,
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
    {
      provide: APP_GUARD,
      useClass: NetworkRateLimiterGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TelemetryInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: IdempotencyInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: RlsContextInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: EtagInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: GracefulDegradationInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: RequestTimeoutInterceptor,
    },
  ],
  exports: [DatabaseDiagnosticService],
})
export class AppModule {}
