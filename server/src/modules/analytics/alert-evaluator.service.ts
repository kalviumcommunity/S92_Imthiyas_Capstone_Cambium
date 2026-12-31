import { Injectable } from '@nestjs/common';

export type AlertSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface ActiveAlert {
  id: string;
  severity: AlertSeverity;
  title: string;
  summary: string;
  metricValue: number | string;
  threshold: number | string;
  runbookId: string;
}

export interface AlertEvaluationInput {
  totalRequests: number;
  errorRatePercent: number;
  p95LatencyMs: number;
  activeConnections: number;
  maxConnections: number;
  activeLocks?: number;
  slowQueriesCount?: number;
  oldestPendingJobAgeSeconds?: number;
  deadJobsCount?: number;
  openCircuitBreakers?: string[];
  aiCallsCount?: number;
  aiFailureOrFallbackRatePct?: number;
  redisStatus?: 'connected' | 'degraded';
  redisReason?: string;
  latestBackupAgeHours?: number | null;
  latestArchiveCronAgeDays?: number | null;
  storageDurable?: boolean;
  isProduction?: boolean;
}

@Injectable()
export class AlertEvaluatorService {
  evaluate(input: AlertEvaluationInput): ActiveAlert[] {
    const alerts: ActiveAlert[] = [];

    if (input.totalRequests >= 20 && input.errorRatePercent > 10) {
      alerts.push({
        id: 'ERROR_RATE_HIGH',
        severity: 'CRITICAL',
        title: 'API HTTP 5xx Error Rate Critical',
        summary: 'Backend error rate exceeded 10% over active request window.',
        metricValue: `${input.errorRatePercent}%`,
        threshold: '> 10%',
        runbookId: 'RB-OBS-01',
      });
    } else if (input.totalRequests >= 10 && input.errorRatePercent > 3) {
      alerts.push({
        id: 'ERROR_RATE_HIGH',
        severity: 'WARNING',
        title: 'API HTTP Error Rate Elevated',
        summary: 'Backend error rate exceeded 3% warning threshold.',
        metricValue: `${input.errorRatePercent}%`,
        threshold: '> 3%',
        runbookId: 'RB-OBS-01',
      });
    }

    if (input.p95LatencyMs > 2000) {
      alerts.push({
        id: 'LATENCY_P95_ELEVATED',
        severity: 'CRITICAL',
        title: 'API p95 Latency Above 2s Budget',
        summary: 'Tail API latency crossed critical 2000ms SLO threshold.',
        metricValue: `${input.p95LatencyMs}ms`,
        threshold: '> 2000ms',
        runbookId: 'RB-OBS-02',
      });
    } else if (input.p95LatencyMs > 750) {
      alerts.push({
        id: 'LATENCY_P95_ELEVATED',
        severity: 'WARNING',
        title: 'API p95 Latency Above 750ms Target',
        summary: 'Tail API latency exceeded 750ms warning threshold.',
        metricValue: `${input.p95LatencyMs}ms`,
        threshold: '> 750ms',
        runbookId: 'RB-OBS-02',
      });
    }

    const poolRatio =
      input.maxConnections > 0 ? input.activeConnections / input.maxConnections : 0;
    if (poolRatio >= 0.85 || (input.activeLocks || 0) >= 5) {
      alerts.push({
        id: 'DB_SATURATION_OR_LOCKS',
        severity: 'CRITICAL',
        title: 'PostgreSQL Pool Saturation or Lock Contention',
        summary: 'Database connection pool utilization >= 85% or blocking locks >= 5.',
        metricValue: `pool=${Math.round(poolRatio * 100)}%, locks=${input.activeLocks || 0}`,
        threshold: 'pool >= 85% or locks >= 5',
        runbookId: 'RB-OBS-02',
      });
    } else if ((input.slowQueriesCount || 0) >= 3) {
      alerts.push({
        id: 'DB_SATURATION_OR_LOCKS',
        severity: 'WARNING',
        title: 'Slow PostgreSQL Queries Detected',
        summary: 'Multiple active queries exceeded 1000ms runtime.',
        metricValue: input.slowQueriesCount || 0,
        threshold: '>= 3 queries > 1000ms',
        runbookId: 'RB-OBS-02',
      });
    }

    const jobAge = input.oldestPendingJobAgeSeconds || 0;
    const dead = input.deadJobsCount || 0;
    if (jobAge > 1800 || dead >= 5) {
      alerts.push({
        id: 'QUEUE_BACKLOG_STALE',
        severity: 'CRITICAL',
        title: 'Background Job Queue Stalled or Dead-Letter Spike',
        summary: 'Oldest queued job age > 30m or dead-letter queue >= 5.',
        metricValue: `age=${jobAge}s, dead=${dead}`,
        threshold: 'age > 1800s or dead >= 5',
        runbookId: 'RB-OBS-04',
      });
    } else if (jobAge > 300 || dead >= 1) {
      alerts.push({
        id: 'QUEUE_BACKLOG_STALE',
        severity: 'WARNING',
        title: 'Background Queue Backlog Growing',
        summary: 'Pending background jobs delayed > 5m or dead-letter jobs present.',
        metricValue: `age=${jobAge}s, dead=${dead}`,
        threshold: 'age > 300s or dead >= 1',
        runbookId: 'RB-OBS-04',
      });
    }

    if (input.openCircuitBreakers && input.openCircuitBreakers.length > 0) {
      alerts.push({
        id: 'CIRCUIT_BREAKER_OPEN',
        severity: 'WARNING',
        title: 'External Provider Circuit Breaker OPEN',
        summary: `Degraded upstream services operating in fallback mode: ${input.openCircuitBreakers.join(', ')}`,
        metricValue: input.openCircuitBreakers.length,
        threshold: '0 OPEN breakers',
        runbookId: 'RB-OBS-07',
      });
    }

    if ((input.aiCallsCount || 0) >= 5 && (input.aiFailureOrFallbackRatePct || 0) > 25) {
      alerts.push({
        id: 'AI_FAILURE_SPIKE',
        severity: 'WARNING',
        title: 'AI Workflow Fallback / Failure Rate Spike',
        summary: 'Gemini provider calls degraded into fallback/error above 25%.',
        metricValue: `${input.aiFailureOrFallbackRatePct}%`,
        threshold: '> 25%',
        runbookId: 'RB-OBS-07',
      });
    }

    if (input.redisStatus === 'degraded') {
      alerts.push({
        id: 'REDIS_DEGRADED',
        severity: input.redisReason === 'unconfigured' ? 'INFO' : 'WARNING',
        title: 'Redis Cache & Broker Degraded',
        summary: `Operating in single-replica in-memory fallback (reason: ${input.redisReason || 'unknown'}).`,
        metricValue: input.redisReason || 'degraded',
        threshold: 'connected',
        runbookId: 'RB-OBS-03',
      });
    }

    if (input.latestBackupAgeHours !== undefined) {
      if (input.latestBackupAgeHours === null || input.latestBackupAgeHours > 72) {
        alerts.push({
          id: 'BACKUP_STALE_OR_MISSING',
          severity: 'CRITICAL',
          title: 'Verified Database Backup Missing or Stale',
          summary: 'No verified backup recorded within the last 72 hours.',
          metricValue: input.latestBackupAgeHours === null ? 'missing' : `${input.latestBackupAgeHours}h`,
          threshold: '<= 72h',
          runbookId: 'RB-OBS-05',
        });
      } else if (input.latestBackupAgeHours > 36) {
        alerts.push({
          id: 'BACKUP_STALE_OR_MISSING',
          severity: 'WARNING',
          title: 'Database Backup Older Than 36h',
          summary: 'Expected daily backup window appears overdue.',
          metricValue: `${input.latestBackupAgeHours}h`,
          threshold: '<= 36h',
          runbookId: 'RB-OBS-05',
        });
      }
    }

    if (input.latestArchiveCronAgeDays !== undefined) {
      if (input.latestArchiveCronAgeDays === null || input.latestArchiveCronAgeDays > 8) {
        alerts.push({
          id: 'CRON_JOB_MISSED',
          severity: 'WARNING',
          title: 'Weekly Archive Cron Execution Overdue',
          summary:
            input.latestArchiveCronAgeDays === null
              ? 'No completed POST /api/v1/ingestion/archive-expired run has been recorded yet.'
              : 'POST /api/v1/ingestion/archive-expired has not completed in > 8 days.',
          metricValue:
            input.latestArchiveCronAgeDays === null
              ? 'never'
              : `${input.latestArchiveCronAgeDays.toFixed(1)}d`,
          threshold: '<= 8d',
          runbookId: 'RB-OBS-04',
        });
      }
    }

    if (input.isProduction && input.storageDurable === false) {
      alerts.push({
        id: 'STORAGE_NON_DURABLE',
        severity: 'WARNING',
        title: 'Upload Storage Is Non-Durable',
        summary: 'Artifact uploads use ephemeral local disk and will be lost on redeploy.',
        metricValue: 'local_ephemeral',
        threshold: 'durable=true',
        runbookId: 'RB-OBS-06',
      });
    }

    return alerts;
  }
}
