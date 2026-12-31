import { Injectable, OnModuleInit, OnModuleDestroy, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import {
  QUEUE_NAMES,
  JOB_NAMES,
  IngestionJobData,
  EmbeddingJobData,
  EmailJobData,
  DigestJobData,
} from './queue.constants';
import { BackgroundJob } from '../../database/entities/background-job.entity';
import { buildRedisTlsOptions } from '../redis/redis-tls.util';

export function formatIsoWeekKey(date: Date): string {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function parseJobTimeoutMs(raw?: string): number {
  const parsed = Number.parseInt(raw || '120000', 10);
  if (!Number.isFinite(parsed) || parsed < 5_000) return 120_000;
  return parsed;
}

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);

  private redisClient: Redis | null = null;
  private isRedisAvailable = false;

  private ingestionQueue: Queue<IngestionJobData> | null = null;
  private embeddingQueue: Queue<EmbeddingJobData> | null = null;
  private emailQueue: Queue<EmailJobData> | null = null;
  private digestQueue: Queue<DigestJobData> | null = null;

  private activeWorkers: Worker[] = [];
  private workerConnections: Redis[] = [];
  private pgWorkerTimer: NodeJS.Timeout | null = null;
  private isPollingPgJobs = false;
  private readonly maxConcurrentPgJobs = 3;

  /**
   * Bounded exponential backoff (max 5 retries, capped at 5s).
   * Returns null after cap so startup degrades gracefully in ₹0 zero-Redis mode.
   */
  static boundedRetryStrategy(times: number): number | null {
    if (times > 5) return null;
    return Math.min(500 * Math.pow(2, times - 1), 5000);
  }

  // Fallback processors registered per queue
  private processors = new Map<
    string,
    (job: { id: string; name: string; data: any }, signal?: AbortSignal) => Promise<any>
  >();
  private inMemoryMetrics = {
    ingestion: { active: 0, completed: 0, failed: 0 },
    embedding: { active: 0, completed: 0, failed: 0 },
    email: { active: 0, completed: 0, failed: 0 },
    digest: { active: 0, completed: 0, failed: 0 },
  };

  constructor(
    @Optional()
    @InjectRepository(BackgroundJob)
    private readonly jobRepo?: Repository<BackgroundJob>,
    @Optional()
    private readonly dataSource?: DataSource,
  ) {}

  async onModuleInit() {
    const redisUrl = process.env.REDIS_URL;
    const redisHost = process.env.REDIS_HOST || '127.0.0.1';
    const redisPort = parseInt(process.env.REDIS_PORT || '6379', 10);
    const redisPassword = process.env.REDIS_PASSWORD || undefined;

    try {
      const redisOptions = {
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
        connectTimeout: 2000,
        lazyConnect: true,
        retryStrategy: QueueService.boundedRetryStrategy,
        ...buildRedisTlsOptions(redisUrl),
      };

      this.redisClient = redisUrl
        ? new Redis(redisUrl, redisOptions)
        : new Redis({
            host: redisHost,
            port: redisPort,
            password: redisPassword,
            ...redisOptions,
          });

      this.redisClient.on('error', () => {
        // Prevent unhandled error event during initial connection probe
      });

      const connectPromise = this.redisClient.connect().catch(() => {
        // Ignored; handled by PostgreSQL durable fallback below
      });
      await Promise.race([
        connectPromise,
        new Promise<void>((resolve) => setTimeout(resolve, 2500)),
      ]);

      this.isRedisAvailable =
        this.redisClient.status === 'ready' || this.redisClient.status === 'connect';

      if (this.isRedisAvailable) {
        const connection = this.redisClient;
        this.ingestionQueue = new Queue(QUEUE_NAMES.INGESTION, { connection });
        this.embeddingQueue = new Queue(QUEUE_NAMES.EMBEDDING, { connection });
        this.emailQueue = new Queue(QUEUE_NAMES.EMAIL, { connection });
        this.digestQueue = new Queue(QUEUE_NAMES.DEADLINE_DIGEST, { connection });
        this.logger.log('BullMQ queues registered on Redis backbone (Ingestion, Embedding, Email, Digest)');
      } else {
        if (this.redisClient) {
          this.redisClient.removeAllListeners('error');
          this.redisClient.disconnect(false);
        }
        this.startPostgresJobPoller();
      }
    } catch (err: any) {
      this.logger.warn(`Failed to initialize Redis BullMQ (${err.message}). Using PostgreSQL durable job queue.`);
      this.isRedisAvailable = false;
      this.startPostgresJobPoller();
    }
  }

  private startPostgresJobPoller() {
    if (this.pgWorkerTimer || process.env.NODE_ENV === 'test') return;
    this.logger.log('PostgreSQL durable background_jobs worker active (₹0 zero-Redis mode)');
    this.pgWorkerTimer = setInterval(() => {
      this.processPendingDatabaseJobs().catch((err) => {
        this.logger.error(`PG background worker error: ${err?.message}`);
      });
    }, 3000);
  }

  async onModuleDestroy() {
    if (this.pgWorkerTimer) {
      clearInterval(this.pgWorkerTimer);
      this.pgWorkerTimer = null;
    }
    for (const worker of this.activeWorkers) {
      await worker.close().catch(() => {});
    }
    this.activeWorkers = [];
    if (this.ingestionQueue) await this.ingestionQueue.close().catch(() => {});
    if (this.embeddingQueue) await this.embeddingQueue.close().catch(() => {});
    if (this.emailQueue) await this.emailQueue.close().catch(() => {});
    if (this.digestQueue) await this.digestQueue.close().catch(() => {});
    for (const conn of this.workerConnections) {
      await conn.quit().catch(() => {
        conn.disconnect();
      });
    }
    this.workerConnections = [];
    if (this.redisClient) {
      this.redisClient.disconnect();
    }
  }

  registerProcessor(
    queueName: string,
    processor: (job: { id: string; name: string; data: any }, signal?: AbortSignal) => Promise<any>,
  ) {
    this.processors.set(queueName, processor);

    if (this.isRedisAvailable && this.redisClient) {
      // Dedicated blocking connection per Worker avoids BZPOPMIN starvation across queues
      const workerConnection = this.redisClient.duplicate({
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
        retryStrategy: QueueService.boundedRetryStrategy,
      });
      workerConnection.on('error', (err) => {
        this.logger.warn(`Worker Redis connection error [${queueName}]: ${err?.message || err}`);
      });
      this.workerConnections.push(workerConnection);

      const worker = new Worker(
        queueName,
        async (job) => {
          return processor({ id: job.id || `job-${Date.now()}`, name: job.name, data: job.data });
        },
        { connection: workerConnection },
      );

      worker.on('failed', (job, err) => {
        this.logger.error(`Worker [${queueName}] job ${job?.id} failed: ${err.message}`);
      });

      this.activeWorkers.push(worker);
    }
  }

  async enqueueDurableJob(params: {
    queueName: string;
    jobName: string;
    payload: Record<string, any>;
    idempotencyKey?: string;
    maxAttempts?: number;
  }): Promise<{ id: string; isQueued: boolean; deduplicated?: boolean }> {
    if (this.jobRepo) {
      if (params.idempotencyKey) {
        const existing = await this.jobRepo.findOne({
          where: { idempotencyKey: params.idempotencyKey },
        });
        if (existing) {
          return { id: existing.id, isQueued: true, deduplicated: true };
        }
      }

      const job = this.jobRepo.create({
        queueName: params.queueName,
        jobName: params.jobName,
        payload: params.payload,
        idempotencyKey: params.idempotencyKey || null,
        status: 'QUEUED',
        attempts: 0,
        maxAttempts: params.maxAttempts ?? 3,
        runAt: new Date(),
      });
      try {
        const saved = await this.jobRepo.save(job);
        return { id: saved.id, isQueued: true };
      } catch (err: any) {
        if (err?.code === '23505' && params.idempotencyKey) {
          const existing = await this.jobRepo.findOne({
            where: { idempotencyKey: params.idempotencyKey },
          });
          if (existing) {
            return { id: existing.id, isQueued: true, deduplicated: true };
          }
        }
        throw err;
      }
    }

    // Pure in-memory unit-test fallback when repository is unattached
    const memId = `mem-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const processor = this.processors.get(params.queueName);
    if (processor) {
      setTimeout(async () => {
        try {
          await processor({ id: memId, name: params.jobName, data: params.payload });
        } catch (e) {
          this.logger.warn(`In-memory fallback job failed: ${(e as Error).message}`);
        }
      }, 20);
    }
    return { id: memId, isQueued: true };
  }

  /**
   * Claim and run due PostgreSQL background jobs with SKIP LOCKED and exponential backoff
   */
  async processPendingDatabaseJobs(limit = this.maxConcurrentPgJobs): Promise<number> {
    if (!this.jobRepo || this.isPollingPgJobs) return 0;
    this.isPollingPgJobs = true;

    try {
      let claimed: BackgroundJob[] = [];
      const now = new Date();

      if (this.dataSource && this.dataSource.isInitialized) {
        const staleRunningCutoff = new Date(now.getTime() - 10 * 60_000);
        claimed = await this.dataSource.transaction(async (manager) => {
          const repo = manager.getRepository(BackgroundJob);
          // Reclaim jobs stranded in RUNNING after a worker crash
          await repo
            .createQueryBuilder()
            .update(BackgroundJob)
            .set({ status: 'QUEUED', startedAt: null })
            .where('status = :running AND started_at IS NOT NULL AND started_at < :cutoff', {
              running: 'RUNNING',
              cutoff: staleRunningCutoff,
            })
            .execute();

          const due = await repo
            .createQueryBuilder('job')
            .setLock('pessimistic_write')
            .setOnLocked('skip_locked')
            .where('job.status = :status', { status: 'QUEUED' })
            .andWhere('job.run_at <= :now', { now })
            .orderBy('job.run_at', 'ASC')
            .take(limit)
            .getMany();

          for (const j of due) {
            j.status = 'RUNNING';
            j.startedAt = now;
            j.attempts += 1;
          }
          if (due.length > 0) await repo.save(due);
          return due;
        });
      } else {
        const candidates = await this.jobRepo.find({
          where: { status: 'QUEUED' },
          order: { runAt: 'ASC' },
          take: limit,
        });
        for (const j of candidates) {
          if (new Date(j.runAt) <= now) {
            j.status = 'RUNNING';
            j.startedAt = now;
            j.attempts += 1;
            claimed.push(await this.jobRepo.save(j));
          }
        }
      }

      if (claimed.length === 0) return 0;

      for (const job of claimed) {
        const processor = this.processors.get(job.queueName);
        if (!processor) {
          // Leave queued if processor hasn't registered yet, without counting a failure
          job.status = 'QUEUED';
          job.attempts = Math.max(0, job.attempts - 1);
          await this.jobRepo.save(job);
          continue;
        }

        let execTimer: NodeJS.Timeout | undefined;
        let timedOut = false;
        const abortController = new AbortController();
        try {
          const timeoutMs = parseJobTimeoutMs(process.env.JOB_EXECUTION_TIMEOUT_MS);
          await Promise.race([
            processor({ id: job.id, name: job.jobName, data: job.payload }, abortController.signal),
            new Promise((_, reject) => {
              execTimer = setTimeout(() => {
                timedOut = true;
                abortController.abort();
                reject(
                  new Error(
                    `Job execution timed out after ${timeoutMs}ms (marked DEAD to prevent concurrent duplicate execution)`,
                  ),
                );
              }, timeoutMs);
              execTimer.unref?.();
            }),
          ]);
          job.status = 'COMPLETED';
          job.completedAt = new Date();
          job.lastError = null;
          await this.jobRepo.save(job);
        } catch (err: any) {
          const errorMsg = err?.message || String(err);
          job.lastError = errorMsg;
          if (timedOut || job.attempts >= job.maxAttempts) {
            job.status = 'DEAD';
            this.logger.error(
              `[DEAD_LETTER] Background job ${job.id} (${job.queueName}/${job.jobName}) ${timedOut ? 'timed out' : `exhausted ${job.attempts} attempts`}: ${errorMsg}`,
            );
          } else {
            const backoffMs = Math.min(60000, 2000 * Math.pow(2, job.attempts - 1));
            job.status = 'QUEUED';
            job.runAt = new Date(Date.now() + backoffMs);
          }
          await this.jobRepo.save(job);
        } finally {
          if (execTimer) clearTimeout(execTimer);
        }
      }

      return claimed.length;
    } finally {
      this.isPollingPgJobs = false;
    }
  }

  async addIngestionJob(data: IngestionJobData): Promise<{ id: string; isQueued: boolean }> {
    const jobName = data.source === 'openalex' ? JOB_NAMES.CRAWL_OPENALEX : JOB_NAMES.CRAWL_GRANTS_GOV;
    if (this.isRedisAvailable && this.ingestionQueue) {
      const job = await this.ingestionQueue.add(jobName, data, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      });
      return { id: job.id || `ingest-${Date.now()}`, isQueued: true };
    }
    return this.enqueueDurableJob({
      queueName: QUEUE_NAMES.INGESTION,
      jobName,
      payload: data as any,
    });
  }

  async addEmbeddingJob(data: EmbeddingJobData): Promise<{ id: string; isQueued: boolean }> {
    if (this.isRedisAvailable && this.embeddingQueue) {
      const job = await this.embeddingQueue.add(JOB_NAMES.COMPUTE_EMBEDDING, data, {
        attempts: 2,
        backoff: { type: 'fixed', delay: 2000 },
      });
      return { id: job.id || `embed-${Date.now()}`, isQueued: true };
    }
    return this.enqueueDurableJob({
      queueName: QUEUE_NAMES.EMBEDDING,
      jobName: JOB_NAMES.COMPUTE_EMBEDDING,
      payload: data as any,
      idempotencyKey: `embed:${data.opportunityId}`,
      maxAttempts: 2,
    });
  }

  async addEmailJob(data: EmailJobData): Promise<{ id: string; isQueued: boolean }> {
    if (this.isRedisAvailable && this.emailQueue) {
      const job = await this.emailQueue.add(JOB_NAMES.DISPATCH_EMAIL, data, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 3000 },
      });
      return { id: job.id || `mail-${Date.now()}`, isQueued: true };
    }
    return this.enqueueDurableJob({
      queueName: QUEUE_NAMES.EMAIL,
      jobName: JOB_NAMES.DISPATCH_EMAIL,
      payload: data as any,
    });
  }

  async addDigestJob(data: DigestJobData): Promise<{ id: string; isQueued: boolean; deduplicated?: boolean }> {
    const dt = data.scheduledTime ? new Date(data.scheduledTime) : new Date();
    const idempotencyKey = `weekly-digest:${formatIsoWeekKey(dt)}`;
    if (this.isRedisAvailable && this.digestQueue) {
      const job = await this.digestQueue.add(JOB_NAMES.RUN_WEEKLY_DIGEST, data, {
        attempts: 2,
        jobId: idempotencyKey,
      });
      return { id: job.id || `digest-${Date.now()}`, isQueued: true };
    }
    return this.enqueueDurableJob({
      queueName: QUEUE_NAMES.DEADLINE_DIGEST,
      jobName: JOB_NAMES.RUN_WEEKLY_DIGEST,
      payload: data as any,
      idempotencyKey,
      maxAttempts: 2,
    });
  }

  async getMetrics() {
    if (this.isRedisAvailable) {
      const queuesList = [
        this.ingestionQueue,
        this.embeddingQueue,
        this.emailQueue,
        this.digestQueue,
      ];
      const [ingestionCounts, embeddingCounts, emailCounts, digestCounts] = await Promise.all([
        this.ingestionQueue?.getJobCounts('active', 'completed', 'failed', 'delayed', 'waiting') || { active: 0, completed: 0, failed: 0, delayed: 0, waiting: 0 },
        this.embeddingQueue?.getJobCounts('active', 'completed', 'failed', 'delayed', 'waiting') || { active: 0, completed: 0, failed: 0, delayed: 0, waiting: 0 },
        this.emailQueue?.getJobCounts('active', 'completed', 'failed', 'delayed', 'waiting') || { active: 0, completed: 0, failed: 0, delayed: 0, waiting: 0 },
        this.digestQueue?.getJobCounts('active', 'completed', 'failed', 'delayed', 'waiting') || { active: 0, completed: 0, failed: 0, delayed: 0, waiting: 0 },
      ]);
      const allCounts = [ingestionCounts, embeddingCounts, emailCounts, digestCounts] as Array<Record<string, number>>;
      const queued = allCounts.reduce((acc, c) => acc + Number(c.waiting || 0) + Number(c.delayed || 0), 0);
      const running = allCounts.reduce((acc, c) => acc + Number(c.active || 0), 0);
      const completed = allCounts.reduce((acc, c) => acc + Number(c.completed || 0), 0);
      const dead = allCounts.reduce((acc, c) => acc + Number(c.failed || 0), 0);

      let oldestTs = Infinity;
      for (const q of queuesList) {
        if (!q || typeof q.getWaiting !== 'function') continue;
        try {
          const waiting = await q.getWaiting(0, 0);
          const ts = waiting?.[0]?.timestamp;
          if (typeof ts === 'number' && ts < oldestTs) oldestTs = ts;
        } catch {
          // Ignore individual queue probe failure
        }
      }
      const oldestPendingAgeSeconds =
        Number.isFinite(oldestTs) ? Math.max(0, Math.floor((Date.now() - oldestTs) / 1000)) : 0;

      return {
        mode: 'redis-bullmq',
        isRedisAvailable: true,
        summary: { queued, running, completed, dead, oldestPendingAgeSeconds },
        queues: {
          ingestion: ingestionCounts,
          embedding: embeddingCounts,
          email: emailCounts,
          digest: digestCounts,
        },
      };
    }

    if (this.jobRepo) {
      const [queued, running, completed, dead, oldestQueued] = await Promise.all([
        this.jobRepo.count({ where: { status: 'QUEUED' } }),
        this.jobRepo.count({ where: { status: 'RUNNING' } }),
        this.jobRepo.count({ where: { status: 'COMPLETED' } }),
        this.jobRepo.count({ where: { status: 'DEAD' } }),
        typeof this.jobRepo.findOne === 'function'
          ? this.jobRepo.findOne({
              where: { status: 'QUEUED' },
              order: { createdAt: 'ASC' },
            })
          : Promise.resolve(null),
      ]);
      const oldestRef = oldestQueued?.createdAt || oldestQueued?.runAt;
      const oldestPendingAgeSeconds =
        oldestRef
          ? Math.max(0, Math.floor((Date.now() - new Date(oldestRef).getTime()) / 1000))
          : 0;
      return {
        mode: 'postgres-durable-queue',
        isRedisAvailable: false,
        summary: { queued, running, completed, dead, oldestPendingAgeSeconds },
        queues: this.inMemoryMetrics,
      };
    }

    return {
      mode: 'in-memory-dispatcher',
      isRedisAvailable: false,
      queues: this.inMemoryMetrics,
    };
  }
}
