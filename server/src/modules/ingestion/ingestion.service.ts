import { Injectable, Logger, OnModuleInit, Inject, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ResearchOpportunity } from '../opportunities/entities/research-opportunity.entity';
import { Tag } from '../opportunities/entities/tag.entity';
import {
  GeminiEmbeddingService,
  isFallbackEmbeddingModel,
  isValidEmbeddingVector,
} from '../ai/gemini-embedding.service';
import { GrantsGovCrawler, CrawledOpportunity } from './crawlers/grants-gov.crawler';
import { sanitizeHttpUrl } from './crawlers/crawler-http.util';
import { OpenAlexCrawler } from './crawlers/openalex.crawler';
import { ArxivCrawler } from './crawlers/arxiv.crawler';
import { CrossrefCrawler } from './crawlers/crossref.crawler';
import { DoajCrawler } from './crawlers/doaj.crawler';
import { QueueService } from '../../common/queues/queue.service';
import { QUEUE_NAMES, IngestionJobData } from '../../common/queues/queue.constants';
import { MultiTierCacheService } from '../performance/multi-tier-cache.service';

export interface CrawlExecutionResult {
  source: 'grants_gov' | 'openalex' | 'arxiv' | 'crossref' | 'doaj' | 'all';
  totalDiscovered: number;
  newlyIngested: number;
  skippedDuplicates: number;
  skippedFallbacks?: number;
  durationMs: number;
  timestamp: string;
  items: Array<{ title: string; organization: string; id: string; status: 'created' | 'duplicate' | 'skipped_fallback' }>;
}

const DOI_EXTRACT_REGEX = /\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/i;
const ARXIV_EXTRACT_REGEX = /arxiv\.org\/(?:abs|pdf)\/([0-9]{4}\.[0-9]{4,5}(?:v\d+)?)/i;

export function extractCanonicalIdentifier(item: {
  doi?: string;
  externalId?: string;
  link?: string;
}): string | null {
  if (item.doi) {
    const m = item.doi.match(DOI_EXTRACT_REGEX);
    if (m) return `doi:${m[1].toLowerCase().replace(/[.,;)]+$/, '')}`;
  }
  if (item.link) {
    const doiMatch = item.link.match(DOI_EXTRACT_REGEX);
    if (doiMatch) return `doi:${doiMatch[1].toLowerCase().replace(/[.,;)]+$/, '')}`;
    const arxivMatch = item.link.match(ARXIV_EXTRACT_REGEX);
    if (arxivMatch) return `arxiv:${arxivMatch[1].toLowerCase()}`;
    try {
      const parsed = new URL(item.link);
      return `url:${parsed.hostname.toLowerCase()}${parsed.pathname.replace(/\/+$/, '')}`;
    } catch {
      // non-URL link
    }
  }
  if (item.externalId) {
    return `ext:${item.externalId.trim().toLowerCase()}`;
  }
  return null;
}

@Injectable()
export class IngestionService implements OnModuleInit {
  private readonly logger = new Logger(IngestionService.name);

  private lastExecution: CrawlExecutionResult | null = null;
  private totalIngestedHistorical = 0;

  constructor(
    @InjectRepository(ResearchOpportunity)
    private readonly oppRepo: Repository<ResearchOpportunity>,
    @InjectRepository(Tag)
    private readonly tagRepo: Repository<Tag>,
    @Inject(GeminiEmbeddingService)
    private readonly geminiEmbeddingService: GeminiEmbeddingService,
    @Inject(GrantsGovCrawler)
    private readonly grantsGovCrawler: GrantsGovCrawler,
    @Inject(OpenAlexCrawler)
    private readonly openAlexCrawler: OpenAlexCrawler,
    @Inject(ArxivCrawler)
    private readonly arxivCrawler: ArxivCrawler,
    @Inject(CrossrefCrawler)
    private readonly crossrefCrawler: CrossrefCrawler,
    @Inject(DoajCrawler)
    private readonly doajCrawler: DoajCrawler,
    @Inject(QueueService)
    private readonly queueService: QueueService,
    @Optional()
    private readonly cacheService?: MultiTierCacheService,
  ) {}

  private async invalidateOpportunityCatalogCaches(): Promise<void> {
    if (!this.cacheService) return;
    await Promise.allSettled([
      this.cacheService.invalidate('opp:stats:global'),
      this.cacheService.invalidateByPrefix('opp:list:'),
      this.cacheService.invalidateByPrefix('opp:deadlines:'),
    ]);
  }

  onModuleInit() {
    // Register asynchronous background BullMQ worker
    this.queueService.registerProcessor(QUEUE_NAMES.INGESTION, async (job) => {
      const data: IngestionJobData = job.data;
      this.logger.log(` BullMQ Ingestion Worker processing job ${job.id} for source: ${data.source}`);
      return this.crawlAndIngest(data.source, data.limit || 10);
    });
  }

  /**
   * Execute crawler, check for duplicates, generate Gemini 768-dim embeddings, and persist to PostgreSQL
   */
  async crawlAndIngest(
    source: 'grants_gov' | 'openalex' | 'arxiv' | 'crossref' | 'doaj' | 'all' = 'all',
    limit = 10,
  ): Promise<CrawlExecutionResult> {
    const startTime = Date.now();
    this.logger.log(` Starting automated academic crawler pipeline for source: [${source}] (Limit: ${limit})`);

    const candidates: CrawledOpportunity[] = [];

    if (source === 'grants_gov' || source === 'all') {
      const grants = await this.grantsGovCrawler.crawl(limit);
      candidates.push(...grants);
    }

    if (source === 'openalex' || source === 'all') {
      const papers = await this.openAlexCrawler.crawl(limit);
      candidates.push(...papers);
    }

    if (source === 'arxiv' || source === 'all') {
      const arxivPapers = await this.arxivCrawler.crawl(limit);
      candidates.push(...arxivPapers);
    }

    if (source === 'crossref' || source === 'all') {
      const crossrefPapers = await this.crossrefCrawler.crawl(limit);
      candidates.push(...crossrefPapers);
    }

    if (source === 'doaj' || source === 'all') {
      const doajPapers = await this.doajCrawler.crawl(limit);
      candidates.push(...doajPapers);
    }

    let newlyIngested = 0;
    let skippedDuplicates = 0;
    let skippedFallbacks = 0;
    const isProd = process.env.NODE_ENV === 'production';
    const allowFallbackSeed = process.env.ALLOW_FALLBACK_SEED === 'true';
    const itemsReport: Array<{ title: string; organization: string; id: string; status: 'created' | 'duplicate' | 'skipped_fallback' }> = [];

    for (const item of candidates) {
      if (item.isFallback && isProd && !allowFallbackSeed) {
        skippedFallbacks++;
        itemsReport.push({
          title: item.title,
          organization: item.organization,
          id: item.externalId || 'fallback-skipped',
          status: 'skipped_fallback',
        });
        continue;
      }

      const safeLink = item.link ? sanitizeHttpUrl(item.link, '') || undefined : undefined;
      const canonicalIdentifier = extractCanonicalIdentifier({ ...(item as any), link: safeLink });
      const whereClauses: any[] = [{ title: item.title }];
      if (safeLink) whereClauses.push({ link: safeLink });
      if (canonicalIdentifier) whereClauses.unshift({ canonicalIdentifier });

      // Canonical duplicate detection by DOI/URL identifier, link, or title
      const existing = await this.oppRepo.findOne({
        where: whereClauses,
      });

      if (existing) {
        existing.lastVerifiedAt = new Date();
        if (canonicalIdentifier && !existing.canonicalIdentifier) {
          existing.canonicalIdentifier = canonicalIdentifier;
        }
        await this.oppRepo.save(existing).catch(() => {});
        skippedDuplicates++;
        itemsReport.push({
          title: item.title,
          organization: item.organization,
          id: existing.id,
          status: 'duplicate',
        });
        continue;
      }

      // Resolve or create tags in batch (avoid per-tag N+1 lookups)
      const tagEntities: Tag[] = [];
      if (item.tags && item.tags.length > 0) {
        const uniqueTagNames = Array.from(
          new Set(item.tags.map((t) => t.trim()).filter(Boolean)),
        );
        if (uniqueTagNames.length > 0) {
          const existingTags =
            typeof this.tagRepo.find === 'function'
              ? await this.tagRepo.find({ where: { name: In(uniqueTagNames) } })
              : (
                  await Promise.all(
                    uniqueTagNames.map((name) => this.tagRepo.findOne({ where: { name } })),
                  )
                ).filter((t): t is Tag => Boolean(t));
          const tagMap = new Map(existingTags.map((t) => [t.name, t]));
          for (const tagName of uniqueTagNames) {
            let tag = tagMap.get(tagName);
            if (!tag) {
              tag = this.tagRepo.create({ name: tagName });
              tag = await this.tagRepo.save(tag);
              tagMap.set(tagName, tag);
            }
            tagEntities.push(tag);
          }
        }
      }

      // Compute high-dimensional semantic embedding via Google Gemini; never persist non-semantic fallback vectors.
      const embeddingText = `${item.title}. ${item.organization}. ${item.description}`;
      const embeddingResult = await this.geminiEmbeddingService.generateEmbedding(embeddingText, {
        callerScope: 'system_ingestion',
      });
      const hasValidLiveEmbedding =
        !embeddingResult?.isMockFallback &&
        !isFallbackEmbeddingModel(embeddingResult?.model) &&
        isValidEmbeddingVector(embeddingResult?.embedding, 768);

      // Persist to PostgreSQL 3NF table with canonical provenance & verification timestamp
      const newOpp = this.oppRepo.create({
        title: item.title,
        organization: item.organization,
        type: item.type,
        deadline: item.deadline,
        description: item.description,
        link: safeLink,
        canonicalIdentifier,
        provenance: item.isFallback
          ? 'SYNTHETIC_FALLBACK_CACHE'
          : source === 'all'
            ? 'MULTI_SOURCE_INGESTION'
            : source.toUpperCase(),
        isArchived: false,
        lastVerifiedAt: new Date(),
        tags: tagEntities,
        embedding: hasValidLiveEmbedding ? embeddingResult.embedding : undefined,
        embeddingModel: hasValidLiveEmbedding ? embeddingResult.model : null,
        embeddingSpaceStatus: hasValidLiveEmbedding ? 'active_verified_model' : 'missing',
      });

      const saved = (await this.oppRepo.save(newOpp)) as ResearchOpportunity;
      newlyIngested++;
      this.totalIngestedHistorical++;

      itemsReport.push({
        title: saved.title,
        organization: saved.organization,
        id: saved.id,
        status: 'created',
      });
    }

    if (newlyIngested > 0) {
      await this.invalidateOpportunityCatalogCaches();
    }

    const durationMs = Date.now() - startTime;
    const result: CrawlExecutionResult = {
      source,
      totalDiscovered: candidates.length,
      newlyIngested,
      skippedDuplicates,
      skippedFallbacks,
      durationMs,
      timestamp: new Date().toISOString(),
      items: itemsReport,
    };

    this.lastExecution = result;
    this.logger.log(
      ` Crawler run finished in ${durationMs}ms: Discovered ${candidates.length}, Ingested ${newlyIngested}, Duplicates ${skippedDuplicates}, SkippedFallbacks ${skippedFallbacks}`,
    );

    return result;
  }

  /**
   * Archive opportunities whose deadline has elapsed (EW-405 staleness rollover).
   */
  async archiveExpiredOpportunities(now: Date = new Date()): Promise<{ archivedCount: number }> {
    const res = await this.oppRepo
      .createQueryBuilder()
      .update(ResearchOpportunity)
      .set({ isArchived: true })
      .where('is_archived = false AND deadline IS NOT NULL AND deadline < :now', { now })
      .execute();
    const archivedCount = typeof res?.affected === 'number' ? res.affected : 0;
    if (archivedCount > 0) {
      await this.invalidateOpportunityCatalogCaches();
      this.logger.log(`Archived ${archivedCount} expired research opportunities.`);
    }
    return { archivedCount };
  }

  /**
   * Enqueue asynchronous crawler run via BullMQ
   */
  async triggerAsyncCrawl(source: 'grants_gov' | 'openalex' | 'arxiv' | 'crossref' | 'doaj' | 'all' = 'all', limit = 10) {
    return this.queueService.addIngestionJob({
      source,
      limit,
      triggeredBy: 'manual-api',
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Get overall ingestion service metrics and queue state
   */
  async getStatus() {
    const totalCount = await this.oppRepo.count();
    const queueMetrics = await this.queueService.getMetrics();

    return {
      status: 'active',
      totalCatalogOpportunities: totalCount,
      totalIngestedHistorical: this.totalIngestedHistorical,
      lastExecution: this.lastExecution,
      queues: queueMetrics,
      crawlers: [
        { name: 'GrantsGovCrawler', type: 'Federal Grants (NSF/NIH/DOE)', status: 'ready' },
        { name: 'OpenAlexCrawler', type: 'Scholarly Works & CFPs', status: 'ready' },
        { name: 'ArxivCrawler', type: 'Cornell arXiv Computer Science & AI Preprints', status: 'ready' },
        { name: 'CrossrefCrawler', type: 'Crossref Official DOI Metadata Registry', status: 'ready' },
        { name: 'DoajCrawler', type: 'Directory of Open Access Journals (Peer-Reviewed)', status: 'ready' },
      ],
    };
  }
}
