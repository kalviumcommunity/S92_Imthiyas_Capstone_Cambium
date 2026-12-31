import { Injectable, Logger, OnModuleInit, OnModuleDestroy, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThan } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Bookmark } from '../../bookmarks/entities/bookmark.entity';
import { ResearchOpportunity } from '../../opportunities/entities/research-opportunity.entity';
import { EmailService, EmailSendResult } from '../email.service';
import { QueueService, formatIsoWeekKey } from '../../../common/queues/queue.service';
import { QUEUE_NAMES } from '../../../common/queues/queue.constants';

export interface DigestRunSummary {
  executedAt: string;
  lookaheadDays: number;
  totalScholarsAudited: number;
  scholarsWithDeadlines: number;
  totalDeadlinesNotified: number;
  failedRecipients: number;
  truncated: boolean;
  dispatches: EmailSendResult[];
  durationMs: number;
}

@Injectable()
export class DeadlineDigestWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DeadlineDigestWorker.name);

  private lastRunSummary: DigestRunSummary | null = null;
  private lastDispatchedWeekKey: string | null = null;
  private cronTimer: NodeJS.Timeout | null = null;

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Bookmark)
    private readonly bookmarkRepo: Repository<Bookmark>,
    @InjectRepository(ResearchOpportunity)
    private readonly oppRepo: Repository<ResearchOpportunity>,
    @Inject(EmailService)
    private readonly emailService: EmailService,
    @Inject(QueueService)
    private readonly queueService: QueueService,
  ) {}

  onModuleInit() {
    // 1. Register BullMQ Worker processor for the deadline digest queue
    this.queueService.registerProcessor(QUEUE_NAMES.DEADLINE_DIGEST, async (job, signal) => {
      this.logger.log(` BullMQ Deadline Digest Worker processing scheduled job: ${job.id}`);
      return this.runWeeklyDeadlineDigest(job.data?.lookaheadDays || 14, signal);
    });

    // 2. Schedule Monday 08:00 UTC check interval (guarded per ISO week so timer drift cannot skip/double-fire)
    this.setupMondayCronSchedule();
  }

  onModuleDestroy() {
    if (this.cronTimer) {
      clearInterval(this.cronTimer);
      this.cronTimer = null;
    }
  }

  private setupMondayCronSchedule() {
    this.cronTimer = setInterval(() => {
      const now = new Date();
      if (now.getUTCDay() === 1 && now.getUTCHours() === 8) {
        const weekKey = formatIsoWeekKey(now);
        if (this.lastDispatchedWeekKey === weekKey) return;
        this.lastDispatchedWeekKey = weekKey;
        this.logger.log(' Cron trigger: Monday 08:00 UTC window detected. Dispatching Weekly Deadline Digest...');
        this.queueService
          .addDigestJob({
            lookaheadDays: 14,
            scheduledTime: now.toISOString(),
          })
          .catch((err) => {
            this.lastDispatchedWeekKey = null;
            this.logger.error(`Failed to enqueue scheduled Monday digest: ${err.message}`);
          });
      }
    }, 1000 * 60 * 5);
    this.cronTimer.unref?.();
  }

  /**
   * Core deadline digest execution:
   * 1. Keyset-paginates active bookmarks ordered by bookmark.id ASC (prevents skip/dup drift).
   * 2. Excludes archived opportunities and enforces per-recipient fault isolation.
   * 3. Never uses fabricated fallback email addresses.
   */
  async runWeeklyDeadlineDigest(lookaheadDays = 14, signal?: AbortSignal): Promise<DigestRunSummary> {
    const startTime = Date.now();
    this.logger.log(` Executing Weekly Deadline Digest analysis (Lookahead window: ${lookaheadDays} days)...`);

    const now = new Date();
    const cutoff = new Date(now.getTime() + lookaheadDays * 24 * 60 * 60 * 1000);

    const pageSize = 200;
    const maxPages = 50;
    let cursorId: string | undefined;
    let truncated = false;
    const userMap = new Map<string, { user: User; opportunities: ResearchOpportunity[] }>();

    for (let page = 0; page < maxPages; page++) {
      if (signal?.aborted) {
        throw new Error('Deadline digest aborted by execution timeout.');
      }

      const bookmarks = await this.bookmarkRepo.find({
        relations: {
          user: true,
          opportunity: true,
        },
        where: {
          ...(cursorId ? { id: MoreThan(cursorId) } : {}),
          opportunity: {
            deadline: Between(now, cutoff),
            isArchived: false,
          },
        },
        order: { id: 'ASC' },
        take: pageSize,
      });
      if (bookmarks.length === 0) break;

      for (const bm of bookmarks) {
        if (!bm.user || !bm.opportunity) continue;
        const userId = bm.user.id;
        if (!userMap.has(userId)) {
          userMap.set(userId, { user: bm.user, opportunities: [] });
        }
        userMap.get(userId)!.opportunities.push(bm.opportunity);
      }

      cursorId = bookmarks[bookmarks.length - 1].id;
      if (bookmarks.length < pageSize) break;
      if (page === maxPages - 1) {
        truncated = true;
        this.logger.warn(
          `Deadline Digest hit pagination safety cap (${maxPages * pageSize} bookmarks); remaining bookmarks were truncated.`,
        );
      }
    }

    const dispatches: EmailSendResult[] = [];
    const sentUserIds = new Set<string>();
    let totalDeadlinesNotified = 0;
    let failedRecipients = 0;

    for (const [userId, { user, opportunities }] of userMap.entries()) {
      if (signal?.aborted) {
        throw new Error('Deadline digest aborted by execution timeout.');
      }
      if (opportunities.length === 0 || !user.email || sentUserIds.has(userId)) continue;

      const scholarName = user.fullName || user.username || 'Scholar';
      try {
        const sendResult = await this.emailService.sendWeeklyDeadlineDigest(
          user.email,
          scholarName,
          opportunities,
        );
        dispatches.push(sendResult);
        sentUserIds.add(userId);
        totalDeadlinesNotified += opportunities.length;
      } catch (err: any) {
        failedRecipients += 1;
        this.logger.warn(`Failed to dispatch deadline digest to user ${userId}: ${err?.message || err}`);
      }
    }

    const summary: DigestRunSummary = {
      executedAt: new Date().toISOString(),
      lookaheadDays,
      totalScholarsAudited: await this.userRepo.count(),
      scholarsWithDeadlines: sentUserIds.size,
      totalDeadlinesNotified,
      failedRecipients,
      truncated,
      dispatches,
      durationMs: Date.now() - startTime,
    };

    this.lastRunSummary = summary;
    this.logger.log(
      ` Deadline Digest complete: Dispatched to ${summary.scholarsWithDeadlines} scholars (${summary.totalDeadlinesNotified} expiring grants notified, ${summary.failedRecipients} failed) in ${summary.durationMs}ms`,
    );

    return summary;
  }

  getLastRunSummary() {
    return this.lastRunSummary;
  }
}
