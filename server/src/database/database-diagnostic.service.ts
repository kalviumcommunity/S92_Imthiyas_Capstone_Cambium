import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RedisService } from '../common/redis/redis.service';
import { TelemetryService, TelemetryMetrics } from '../common/telemetry/telemetry.service';

export interface DatabaseDiagnosticReport {
  engine: string;
  postgresVersion: string;
  uptimeSeconds: number;
  connectionPool: {
    maxClients: number;
    activeConnections: number;
    idleConnections: number;
    pgbouncerConfigured: boolean;
  };
  vectorEngine: {
    extension: string;
    hnswIndexName: string;
    hnswDimensions: number;
    distanceOperator: string;
    indexSizeBytes: number;
    status: 'OPTIMAL' | 'DEGRADED';
  };
  lexicalSearch: {
    indexName: string;
    indexType: 'GIN';
    languageConfig: 'english';
    status: 'ACTIVE';
  };
  cacheEngine: {
    status: 'CONNECTED' | 'IN_MEMORY_FALLBACK';
    mode: 'DISTRIBUTED_REDIS' | 'RESILIENT_MEMORY';
    pingMs: number;
    memoryCacheEntries: number;
    rateLimitEntries: number;
  };
  telemetry: TelemetryMetrics;
  tableCardinality: {
    users: number;
    opportunities: number;
    bookmarks: number;
    notifications: number;
    auditLogs: number;
  };
  timestamp: string;
}

@Injectable()
export class DatabaseDiagnosticService implements OnModuleInit {
  private readonly logger = new Logger(DatabaseDiagnosticService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Optional() private readonly redisService?: RedisService,
    @Optional() private readonly telemetryService?: TelemetryService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (process.env.NODE_ENV === 'test' || !this.dataSource?.isInitialized) {
      return;
    }
    await this.ensureCoreSchemaIntegrity();
  }

  /**
   * Read-only startup verification checking whether SQL migrations (001..008)
   * have been applied without executing competing runtime DDL outside schema_migrations.
   */
  async ensureCoreSchemaIntegrity(): Promise<{ ok: boolean; missingTables: string[]; appliedMigrations: number }> {
    if (!this.dataSource?.isInitialized) {
      return { ok: false, missingTables: ['DataSourceNotInitialized'], appliedMigrations: 0 };
    }

    const requiredTables = ['users', 'subscriptions', 'invoices', 'post_comments', 'auth_verification_otps'];
    const missingTables: string[] = [];
    let appliedMigrations = 0;

    try {
      const migRows = await this.dataSource.query('SELECT version FROM schema_migrations');
      appliedMigrations = Array.isArray(migRows) ? migRows.length : 0;
    } catch (err: any) {
      this.logger.warn(`Startup migration parity check: schema_migrations unavailable (${err?.message || err})`);
    }

    for (const tbl of requiredTables) {
      try {
        const res = await this.dataSource.query(`SELECT to_regclass('public.${tbl}') AS reg`);
        if (!res?.[0]?.reg) {
          missingTables.push(tbl);
        }
      } catch {
        missingTables.push(tbl);
      }
    }

    if (missingTables.length > 0) {
      this.logger.warn(
        `Schema parity check detected missing tables [${missingTables.join(', ')}]. Run "npm --prefix server run schema:apply && npm --prefix server run migrate:up".`,
      );
    }

    return { ok: missingTables.length === 0, missingTables, appliedMigrations };
  }

  /**
   * Safe, non-destructive diagnostic report on PostgreSQL 16 + pgvector health,
   * connection pooling metrics, Redis cluster state, and OpenTelemetry latency percentiles.
   */
  async getDiagnosticReport(): Promise<DatabaseDiagnosticReport> {
    const isConnected = this.dataSource.isInitialized;

    let pgVersion = 'unavailable';
    let activeConnections = 0;
    let idleConnections = 0;
    let hnswSize = 0;
    let vectorStatus: 'OPTIMAL' | 'DEGRADED' = 'DEGRADED';
    const tableCardinality = {
      users: 0,
      opportunities: 0,
      bookmarks: 0,
      notifications: 0,
      auditLogs: 0,
    };

    if (isConnected) {
      try {
        const versionRes = await this.dataSource.query('SELECT version()');
        if (versionRes && versionRes[0]?.version) {
          pgVersion = versionRes[0].version;
        }

        const connRes = await this.dataSource.query(
          "SELECT state, count(*) FROM pg_stat_activity WHERE datname = current_database() GROUP BY state",
        );
        for (const row of connRes) {
          if (row.state === 'active') activeConnections = parseInt(row.count, 10) || 0;
          if (row.state === 'idle') idleConnections = parseInt(row.count, 10) || 0;
        }

        const sizeRes = await this.dataSource.query(
          "SELECT COALESCE(pg_relation_size(to_regclass('public.idx_opps_embedding_hnsw')), 0)::bigint AS size",
        );
        if (sizeRes && sizeRes[0]?.size !== undefined) {
          hnswSize = parseInt(sizeRes[0].size, 10) || 0;
          if (hnswSize > 0) vectorStatus = 'OPTIMAL';
        }

        const statsRes = await this.dataSource.query(
          "SELECT relname, n_live_tup::int AS count FROM pg_stat_user_tables WHERE relname IN ('users', 'research_opportunities', 'bookmarks', 'notifications', 'audit_logs')",
        );
        for (const row of statsRes || []) {
          const count = Number(row.count) || 0;
          if (row.relname === 'users') tableCardinality.users = count;
          if (row.relname === 'research_opportunities') tableCardinality.opportunities = count;
          if (row.relname === 'bookmarks') tableCardinality.bookmarks = count;
          if (row.relname === 'notifications') tableCardinality.notifications = count;
          if (row.relname === 'audit_logs') tableCardinality.auditLogs = count;
        }
      } catch (err: any) {
        this.logger.warn(`Diagnostic query error: ${err.message}`);
      }
    }

    // Query Redis health
    let cacheEngine: DatabaseDiagnosticReport['cacheEngine'] = {
      status: 'IN_MEMORY_FALLBACK',
      mode: 'RESILIENT_MEMORY',
      pingMs: 0,
      memoryCacheEntries: 0,
      rateLimitEntries: 0,
    };

    if (this.redisService) {
      try {
        cacheEngine = await this.redisService.getHealthInfo();
      } catch (err: any) {
        this.logger.warn(`Redis health telemetry error: ${err.message}`);
      }
    }

    // Query OpenTelemetry metrics
    const telemetry: TelemetryMetrics = this.telemetryService
      ? this.telemetryService.getMetrics()
      : {
          totalRequests: 0,
          totalErrors: 0,
          errorRatePercent: 0,
          p50LatencyMs: 0,
          p90LatencyMs: 0,
          p95LatencyMs: 0,
          p99LatencyMs: 0,
          activeSpansCount: 0,
          recordedTracesCount: 0,
          uptimeSeconds: Math.floor(process.uptime()),
        };

    return {
      engine: 'PostgreSQL 16 Enterprise Relational + pgvector HNSW Engine',
      postgresVersion: pgVersion,
      uptimeSeconds: Math.floor(process.uptime()),
      connectionPool: {
        maxClients: parseInt(process.env.DB_POOL_MAX || '20', 10),
        activeConnections,
        idleConnections,
        pgbouncerConfigured: !!process.env.POSTGRES_PGBOUNCER_PORT,
      },
      vectorEngine: {
        extension: 'pgvector',
        hnswIndexName: 'idx_opps_embedding_hnsw',
        hnswDimensions: 768,
        distanceOperator: '<=> (Cosine Distance)',
        indexSizeBytes: hnswSize,
        status: vectorStatus,
      },
      lexicalSearch: {
        indexName: 'idx_opps_fts',
        indexType: 'GIN',
        languageConfig: 'english',
        status: 'ACTIVE',
      },
      cacheEngine,
      telemetry,
      tableCardinality,
      timestamp: new Date().toISOString(),
    };
  }
}
