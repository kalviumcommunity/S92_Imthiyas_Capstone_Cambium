import { describe, it, expect } from 'vitest';
import { DatabaseDiagnosticService } from './database-diagnostic.service';

describe('DatabaseDiagnosticService (Advanced DBMS Diagnostics & Pooling)', () => {
  const mockDataSource: any = {
    isInitialized: true,
    query: async (sql: string) => {
      if (sql.includes('version()')) {
        return [{ version: 'PostgreSQL 16.2 on x86_64-pc-linux-gnu' }];
      }
      if (sql.includes('pg_stat_activity')) {
        return [
          { state: 'active', count: '4' },
          { state: 'idle', count: '12' },
        ];
      }
      if (sql.includes('pg_relation_size')) {
        return [{ size: '2097152' }];
      }
      if (sql.includes('pg_stat_user_tables')) {
        return [
          { relname: 'users', count: 42 },
          { relname: 'research_opportunities', count: 18 },
          { relname: 'audit_logs', count: 120 },
        ];
      }
      return [];
    },
  };

  const mockRedisService: any = {
    getHealthInfo: async () => ({
      status: 'CONNECTED',
      mode: 'DISTRIBUTED_REDIS',
      pingMs: 2,
      memoryCacheEntries: 45,
      rateLimitEntries: 12,
    }),
  };

  const mockTelemetryService: any = {
    getMetrics: () => ({
      totalRequests: 1500,
      totalErrors: 5,
      errorRatePercent: 0.33,
      p50LatencyMs: 14,
      p90LatencyMs: 28,
      p95LatencyMs: 42,
      p99LatencyMs: 85,
      activeSpansCount: 3,
      recordedTracesCount: 50,
      uptimeSeconds: 3600,
    }),
  };

  const service = new DatabaseDiagnosticService(mockDataSource, mockRedisService, mockTelemetryService);

  it('should return complete structured diagnostic report with connection pooling metrics', async () => {
    const report = await service.getDiagnosticReport();

    expect(report).toBeDefined();
    expect(report.engine).toContain('PostgreSQL 16');
    expect(report.postgresVersion).toContain('PostgreSQL 16.2');
    expect(report.connectionPool.activeConnections).toBe(4);
    expect(report.connectionPool.idleConnections).toBe(12);
  });

  it('should verify 768-dim pgvector HNSW index and GIN FTS status', async () => {
    const report = await service.getDiagnosticReport();

    expect(report.vectorEngine.hnswIndexName).toBe('idx_opps_embedding_hnsw');
    expect(report.vectorEngine.hnswDimensions).toBe(768);
    expect(report.vectorEngine.distanceOperator).toContain('Cosine Distance');
    expect(report.vectorEngine.status).toBe('OPTIMAL');
    expect(report.lexicalSearch.indexName).toBe('idx_opps_fts');
    expect(report.lexicalSearch.indexType).toBe('GIN');
    expect(report.lexicalSearch.status).toBe('ACTIVE');
  });

  it('should report Redis cluster health and OpenTelemetry latency percentiles', async () => {
    const report = await service.getDiagnosticReport();

    expect(report.cacheEngine).toBeDefined();
    expect(report.cacheEngine.status).toBe('CONNECTED');
    expect(report.cacheEngine.mode).toBe('DISTRIBUTED_REDIS');
    expect(report.cacheEngine.pingMs).toBe(2);

    expect(report.telemetry).toBeDefined();
    expect(report.telemetry.totalRequests).toBe(1500);
    expect(report.telemetry.p95LatencyMs).toBe(42);
  });

  it('should report live table cardinalities from pg_stat_user_tables', async () => {
    const report = await service.getDiagnosticReport();

    expect(report.tableCardinality.users).toBe(42);
    expect(report.tableCardinality.opportunities).toBe(18);
    expect(report.tableCardinality.auditLogs).toBe(120);
  });

  it('should run read-only schema parity checks without executing runtime DDL', async () => {
    const executed: string[] = [];
    const ds: any = {
      isInitialized: true,
      query: async (sql: string) => {
        executed.push(sql);
        if (sql.includes('schema_migrations')) return [{ version: '008_schema_parity_and_rls_fix.sql' }];
        if (sql.includes('to_regclass')) return [{ reg: 'ok' }];
        return [];
      },
    };
    const svc = new DatabaseDiagnosticService(ds);
    const result = await svc.ensureCoreSchemaIntegrity();

    expect(result.ok).toBe(true);
    expect(result.appliedMigrations).toBe(1);
    expect(executed.some((s) => /\bCREATE TABLE\b|\bALTER TABLE\b/i.test(s))).toBe(false);
  });
});
