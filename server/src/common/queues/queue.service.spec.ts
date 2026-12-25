import { describe, it, expect, beforeEach, vi } from 'vitest';

const workerMocks = vi.hoisted(() => ({
  instances: [] as Array<{ name: string; opts: any; on: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> }>,
}));

vi.mock('bullmq', () => ({
  Queue: vi.fn(),
  Worker: class MockWorker {
    on = vi.fn();
    close = vi.fn().mockResolvedValue(undefined);
    constructor(name: string, _processor: any, opts: any) {
      workerMocks.instances.push({ name, opts, on: this.on, close: this.close });
    }
  },
}));

import { QueueService } from './queue.service';

describe('QueueService (Durable PostgreSQL Job Fallback)', () => {
  let service: QueueService;
  let storedJobs: any[];
  let mockJobRepo: any;

  beforeEach(() => {
    storedJobs = [];
    mockJobRepo = {
      findOne: vi.fn(async ({ where }: any) =>
        storedJobs.find((j) => j.idempotencyKey === where.idempotencyKey) || null,
      ),
      create: vi.fn((d) => ({ id: `job-${storedJobs.length + 1}`, ...d })),
      save: vi.fn(async (d) => {
        const idx = storedJobs.findIndex((j) => j.id === d.id);
        if (idx >= 0) storedJobs[idx] = d;
        else storedJobs.push(d);
        return d;
      }),
      find: vi.fn(async ({ where }: any) => storedJobs.filter((j) => j.status === where.status)),
      count: vi.fn(async ({ where }: any) => storedJobs.filter((j) => j.status === where.status).length),
    };
    service = new QueueService(mockJobRepo);
  });

  it('should persist durable jobs and deduplicate by idempotencyKey', async () => {
    const first = await service.enqueueDurableJob({
      queueName: 'cambium-embedding-queue',
      jobName: 'compute-embedding',
      payload: { opportunityId: 'opp-1' },
      idempotencyKey: 'embed:opp-1',
    });
    const dup = await service.enqueueDurableJob({
      queueName: 'cambium-embedding-queue',
      jobName: 'compute-embedding',
      payload: { opportunityId: 'opp-1' },
      idempotencyKey: 'embed:opp-1',
    });

    expect(first.id).toBe('job-1');
    expect(dup.deduplicated).toBe(true);
    expect(storedJobs).toHaveLength(1);
  });

  it('should execute queued jobs and transition failing jobs to DEAD after maxAttempts', async () => {
    let attempts = 0;
    service.registerProcessor('test-queue', async () => {
      attempts += 1;
      throw new Error('Upstream AI rate-limited');
    });

    await service.enqueueDurableJob({
      queueName: 'test-queue',
      jobName: 'analyze',
      payload: { docId: 'd1' },
      maxAttempts: 2,
    });

    await service.processPendingDatabaseJobs(5);
    expect(storedJobs[0].status).toBe('QUEUED'); // scheduled retry with backoff
    expect(storedJobs[0].attempts).toBe(1);

    storedJobs[0].runAt = new Date(Date.now() - 1000);
    await service.processPendingDatabaseJobs(5);
    expect(storedJobs[0].status).toBe('DEAD');
    expect(storedJobs[0].attempts).toBe(2);
    expect(attempts).toBe(2);
    expect(storedJobs[0].lastError).toContain('Upstream AI rate-limited');
  });

  it('should apply bounded exponential backoff retry strategy capped at 5s and max 5 retries (CAN-12)', () => {
    expect(QueueService.boundedRetryStrategy(1)).toBe(500);
    expect(QueueService.boundedRetryStrategy(2)).toBe(1000);
    expect(QueueService.boundedRetryStrategy(3)).toBe(2000);
    expect(QueueService.boundedRetryStrategy(4)).toBe(4000);
    expect(QueueService.boundedRetryStrategy(5)).toBe(5000);
    expect(QueueService.boundedRetryStrategy(6)).toBeNull();
  });

  it('should duplicate Redis connection per Worker and close duplicates on shutdown (CAN-12)', async () => {
    workerMocks.instances.length = 0;
    const dupConnections: any[] = [];
    const mockParentRedis = {
      duplicate: vi.fn(() => {
        const conn = {
          on: vi.fn(),
          quit: vi.fn().mockResolvedValue('OK'),
          disconnect: vi.fn(),
          status: 'ready',
        };
        dupConnections.push(conn);
        return conn;
      }),
      disconnect: vi.fn(),
    };

    const redisQueueSvc = new QueueService();
    (redisQueueSvc as any).isRedisAvailable = true;
    (redisQueueSvc as any).redisClient = mockParentRedis;

    redisQueueSvc.registerProcessor('queue-a', async () => 'a');
    redisQueueSvc.registerProcessor('queue-b', async () => 'b');

    expect(mockParentRedis.duplicate).toHaveBeenCalledTimes(2);
    expect(mockParentRedis.duplicate).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
        retryStrategy: QueueService.boundedRetryStrategy,
      }),
    );
    expect(workerMocks.instances).toHaveLength(2);
    expect(workerMocks.instances[0].opts.connection).toBe(dupConnections[0]);
    expect(workerMocks.instances[1].opts.connection).toBe(dupConnections[1]);
    expect(dupConnections[0]).not.toBe(dupConnections[1]);
    expect(dupConnections[0]).not.toBe(mockParentRedis);

    await redisQueueSvc.onModuleDestroy();
    for (const w of workerMocks.instances) {
      expect(w.close).toHaveBeenCalledTimes(1);
    }
    for (const conn of dupConnections) {
      expect(conn.quit).toHaveBeenCalledTimes(1);
    }
    expect(mockParentRedis.disconnect).toHaveBeenCalledTimes(1);
  });
});
