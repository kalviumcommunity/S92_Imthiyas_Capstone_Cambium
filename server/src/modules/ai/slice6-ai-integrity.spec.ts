import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  GeminiEmbeddingService,
  isFallbackEmbeddingModel,
  isValidEmbeddingVector,
} from './gemini-embedding.service';
import { DocumentRetrievalService } from './document-retrieval.service';
import { HybridSearchService } from '../opportunities/hybrid-search.service';
import { IngestionService } from '../ingestion/ingestion.service';
import { DocumentParserService } from '../reader/document-parser.service';
import { OpportunityType } from '../opportunities/entities/research-opportunity.entity';
import { AssistantService } from '../assistant/assistant.service';
import { CitationVerifierService } from '../assistant/citation-verifier.service';
import { AiObservabilityService } from '../analytics/ai-observability.service';
import { LlmAutocompleteService } from './llm-autocomplete.service';

describe('Remediation 006 — AI Integrity, Embedding-Space Isolation & Provenance', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.GEMINI_API_KEY;
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
  });

  it('validates embedding vectors and detects fallback/untagged models strictly', () => {
    expect(isFallbackEmbeddingModel(null)).toBe(true);
    expect(isFallbackEmbeddingModel('')).toBe(true);
    expect(isFallbackEmbeddingModel('gemini-embedding-001-deterministic-fallback')).toBe(true);
    expect(isFallbackEmbeddingModel('sha256-seed-nonsemantic-v1')).toBe(true);
    expect(isFallbackEmbeddingModel('unavailable')).toBe(true);
    expect(isFallbackEmbeddingModel('gemini-embedding-001')).toBe(false);

    expect(isValidEmbeddingVector(new Array(768).fill(0.01), 768)).toBe(true);
    expect(isValidEmbeddingVector(new Array(3).fill(0.1), 768)).toBe(false);
    expect(isValidEmbeddingVector(new Array(768).fill(0), 768)).toBe(false);
    const withNaN = new Array(768).fill(0.01);
    withNaN[5] = Number.NaN;
    expect(isValidEmbeddingVector(withNaN, 768)).toBe(false);
  });

  it('DocumentRetrievalService skips semantic query completely when embedding is a fallback vector', async () => {
    const addSelectCalls: string[] = [];
    const makeQb = () => {
      const qb: any = {
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        addSelect: vi.fn((expr: string) => {
          addSelectCalls.push(expr);
          return qb;
        }),
        setParameter: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        addOrderBy: vi.fn().mockReturnThis(),
        take: vi.fn().mockReturnThis(),
        getRawAndEntities: vi.fn(async () => ({ entities: [], raw: [] })),
        getMany: vi.fn(async () => [
          {
            id: 'lex-1',
            documentId: 'doc-1',
            contentHash: 'h-lex-1',
            title: 'Quantum Grant',
            content: 'Lexical match content',
            visibility: 'PUBLIC',
            ownerId: 'u1',
          },
        ]),
      };
      return qb;
    };

    const fallbackEmb = {
      generateEmbedding: vi.fn(async () => ({
        embedding: new Array(768).fill(0.05),
        dimension: 768,
        model: 'gemini-embedding-001-deterministic-fallback',
        embeddingVersion: 'v1-768d',
        isMockFallback: true,
      })),
    };

    const svc = new DocumentRetrievalService(
      { createQueryBuilder: vi.fn(() => makeQb()) } as any,
      fallbackEmb as any,
    );

    const out = await svc.retrieveAuthorizedChunks({
      query: 'quantum grant',
      caller: { id: 'u1', organizationId: 'org-1' },
    });

    expect(addSelectCalls.some((s) => s.includes('<=>'))).toBe(false);
    expect(out.usedFallbackEmbedding).toBe(true);
    expect(out.retrievalMode).toBe('lexical_only_fallback');
    expect(out.semanticSkippedReason).toBe('fallback_embedding_excluded_from_live_vector_space');
    expect(out.chunks).toHaveLength(1);
    expect(out.chunks[0].lexicalRank).toBe(1);
    expect(out.chunks[0].semanticRank).toBeUndefined();
  });

  it('DocumentRetrievalService enforces both embeddingModel and embeddingVersion in semantic queries and in-memory fallback', async () => {
    const qb: any = {
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      setParameter: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      addOrderBy: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      getRawAndEntities: vi.fn().mockRejectedValueOnce(new Error('pgvector unavailable')),
      getMany: vi.fn().mockResolvedValueOnce([
        {
          id: 'c-valid',
          documentId: 'doc-v',
          contentHash: 'h-v',
          embedding: new Array(768).fill(0.01),
          embeddingModel: 'gemini-embedding-001',
          embeddingVersion: 'v1-768d',
          embeddingSpaceStatus: 'active_verified_model',
          title: 'Matched Model',
          content: 'text',
        },
        {
          id: 'c-nan',
          documentId: 'doc-nan',
          contentHash: 'h-nan',
          embedding: [Number.NaN, ...new Array(767).fill(0.01)],
          embeddingModel: 'gemini-embedding-001',
          embeddingVersion: 'v1-768d',
          embeddingSpaceStatus: 'active_verified_model',
          title: 'NaN Vector Row',
          content: 'text',
        },
        {
          id: 'c-wrong-model',
          documentId: 'doc-w',
          contentHash: 'h-w',
          embedding: new Array(768).fill(0.01),
          embeddingModel: 'gemini-embedding-001-deterministic-fallback',
          embeddingVersion: 'v1-768d',
          embeddingSpaceStatus: 'quarantined_nonsemantic',
          title: 'Fallback Row',
          content: 'text',
        },
        {
          id: 'c-wrong-ver',
          documentId: 'doc-ver',
          contentHash: 'h-ver',
          embedding: new Array(768).fill(0.01),
          embeddingModel: 'gemini-embedding-001',
          embeddingVersion: 'v0-old',
          embeddingSpaceStatus: 'active_verified_model',
          title: 'Old Version Row',
          content: 'text',
        },
        {
          id: 'c-null-ver',
          documentId: 'doc-nver',
          contentHash: 'h-nver',
          embedding: new Array(768).fill(0.01),
          embeddingModel: 'gemini-embedding-001',
          embeddingVersion: '',
          embeddingSpaceStatus: 'active_verified_model',
          title: 'Empty Version Row',
          content: 'text',
        },
        {
          id: 'c-legacy-space',
          documentId: 'doc-leg',
          contentHash: 'h-leg',
          embedding: new Array(768).fill(0.01),
          embeddingModel: 'gemini-embedding-001',
          embeddingVersion: 'v1-768d',
          embeddingSpaceStatus: 'legacy_unverified',
          title: 'Legacy Unverified Row',
          content: 'text',
        },
      ]).mockResolvedValueOnce([]),
    };

    const liveEmb = {
      generateEmbedding: vi.fn(async () => ({
        embedding: new Array(768).fill(0.01),
        dimension: 768,
        model: 'gemini-embedding-001',
        embeddingVersion: 'v1-768d',
        isMockFallback: false,
      })),
    };

    const svc = new DocumentRetrievalService(
      { createQueryBuilder: vi.fn(() => qb) } as any,
      liveEmb as any,
    );

    const out = await svc.retrieveAuthorizedChunks({
      query: 'model matched query',
      caller: { id: 'u1', organizationId: null },
      topK: 5,
    });

    expect(qb.andWhere).toHaveBeenCalledWith('chunk.embeddingModel = :embeddingModel', {
      embeddingModel: 'gemini-embedding-001',
    });
    expect(qb.andWhere).toHaveBeenCalledWith('chunk.embeddingVersion = :embeddingVersion', {
      embeddingVersion: 'v1-768d',
    });
    expect(out.chunks.map((c) => c.chunk.id)).toEqual(['c-valid']);
  });

  it('HybridSearchService drops OR embedding_model IS NULL and skips semantic on fallback', async () => {
    const andWhereCalls: Array<[string, any]> = [];
    const makeQb = () => {
      const qb: any = {
        leftJoinAndSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn((sql: string, params?: any) => {
          andWhereCalls.push([sql, params]);
          return qb;
        }),
        addSelect: vi.fn().mockReturnThis(),
        setParameter: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        take: vi.fn().mockReturnThis(),
        getRawAndEntities: vi.fn(async () => ({ entities: [], raw: [] })),
        getMany: vi.fn(async () => []),
      };
      return qb;
    };

    const liveEmb = {
      generateEmbedding: vi.fn(async () => ({
        embedding: new Array(768).fill(0.02),
        dimension: 768,
        model: 'gemini-embedding-001',
        embeddingVersion: 'v1-768d',
        isMockFallback: false,
      })),
    };

    const hybridLive = new HybridSearchService(
      { createQueryBuilder: vi.fn(() => makeQb()) } as any,
      liveEmb as any,
    );
    await hybridLive.search({ query: 'climate grant', limit: 5 });

    const modelFilter = andWhereCalls.find(([sql]) => sql.includes('embedding_model'));
    expect(modelFilter?.[0]).toBe('opp.embedding_model = :embeddingModel');
    expect(modelFilter?.[0]).not.toContain('IS NULL');

    // Fallback query must skip semantic search completely
    const fallbackEmb = {
      generateEmbedding: vi.fn(async () => ({
        embedding: new Array(768).fill(0.02),
        dimension: 768,
        model: 'gemini-embedding-001-deterministic-fallback',
        embeddingVersion: 'v1-768d',
        isMockFallback: true,
      })),
    };
    const hybridFallback = new HybridSearchService(
      { createQueryBuilder: vi.fn(() => makeQb()) } as any,
      fallbackEmb as any,
    );
    const fbRes = await hybridFallback.search({ query: 'climate grant', limit: 5 });
    expect(fbRes.usedFallbackEmbedding).toBe(true);
    expect(fbRes.retrievalMode).toBe('empty');
  });

  it('IngestionService never persists fallback SHA-256 vectors into research_opportunities', async () => {
    const oppRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((d: any) => ({ id: 'new-1', ...d })),
      save: vi.fn(async (e: any) => e),
    };
    const tagRepo = { find: vi.fn().mockResolvedValue([]), create: vi.fn(), save: vi.fn() };
    const fallbackEmb = new GeminiEmbeddingService(); // no GEMINI_API_KEY -> fallback
    const openAlexCrawler = {
      crawl: vi.fn().mockResolvedValue([
        {
          title: 'Test Grant',
          organization: 'NSF',
          type: OpportunityType.GRANT,
          description: 'Funding description',
          link: 'https://www.nsf.gov/funding/test',
          tags: [],
        },
      ]),
    };
    const emptyCrawler = { crawl: vi.fn().mockResolvedValue([]) };

    const svc = new IngestionService(
      oppRepo as any,
      tagRepo as any,
      fallbackEmb,
      emptyCrawler as any,
      openAlexCrawler as any,
      emptyCrawler as any,
      emptyCrawler as any,
      emptyCrawler as any,
      { registerProcessor: vi.fn() } as any,
    );

    await svc.crawlAndIngest('openalex', 1);
    expect(oppRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        embedding: undefined,
        embeddingModel: null,
      }),
    );
  });

  it('DocumentParserService stores unavailable metadata instead of fallback vectors and replaces chunks inside a transaction', async () => {
    const txRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
      save: vi.fn().mockResolvedValue([]),
    };
    const transaction = vi.fn(async (fn: any) => fn({ getRepository: () => txRepo }));
    const mockChunkRepo: any = {
      find: vi.fn().mockResolvedValue([]),
      delete: vi.fn(),
      create: vi.fn((x: any) => x),
      save: vi.fn(),
      manager: { transaction },
    };

    const parser = new DocumentParserService(new GeminiEmbeddingService(), mockChunkRepo);
    await parser.ingestDocumentChunks({
      documentId: 'doc-tx-1',
      ownerId: 'u1',
      title: 'Draft Paper',
      rawText: 'Abstract\n\nExperimental methods without live Gemini key.',
    });

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(txRepo.delete).toHaveBeenCalledWith({ documentId: 'doc-tx-1', ownerId: 'u1' });
    expect(txRepo.save).toHaveBeenCalledTimes(1);
    const savedEntities = txRepo.save.mock.calls[0][0];
    expect(savedEntities[0].embedding).toBeUndefined();
    expect(savedEntities[0].embeddingModel).toBe('unavailable');
    expect(savedEntities[0].embeddingVersion).toBe('none');
    expect(savedEntities[0].embeddingSpaceStatus).toBe('missing');
  });

  it('AssistantService surfaces ungroundedNumericClaims, fallback retrievalMode, and fails closed on cost-cap error', async () => {
    process.env.GEMINI_API_KEY = 'valid-test-gemini-key-12345';
    process.env.AI_DAILY_COST_CAP_USD = '0.50';

    const failingObs = {
      isDailyCostCapReached: vi.fn().mockResolvedValue({
        capped: true,
        spentUsd: null,
        checkFailed: true,
      }),
      recordAiInteraction: vi.fn().mockResolvedValue(null),
    };

    const geminiProvider = {
      isConfigured: vi.fn(() => true),
      generateText: vi.fn(),
    };

    const assistant = new AssistantService(
      {
        search: vi.fn().mockResolvedValue({
          results: [
            {
              opportunity: {
                id: 'opp-1',
                title: 'NSF Award',
                organization: 'NSF',
                description: 'Standard grant description with no dollar amount listed.',
                provenance: 'NSF',
              },
              rrfScore: 0.016,
            },
          ],
          retrievalMode: 'lexical_only_fallback',
          usedFallbackEmbedding: true,
        }),
      } as any,
      { findOne: vi.fn() } as any,
      undefined,
      undefined,
      geminiProvider as any,
      {
        retrieveAuthorizedChunks: vi.fn().mockResolvedValue({
          chunks: [],
          latencyMs: 1,
          retrievalMode: 'lexical_only_fallback',
          usedFallbackEmbedding: true,
        }),
      } as any,
      new CitationVerifierService(),
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      failingObs as any,
    );

    const res = await assistant.chat(
      { messages: [{ role: 'user', content: 'Find NSF grant opportunities' }] },
      { id: 'user-1', role: 'RESEARCHER' } as any,
      'req-cap-1',
    );

    // Cost-cap DB failure must fail closed -> external Gemini NOT invoked!
    expect(geminiProvider.generateText).not.toHaveBeenCalled();
    expect(res.aiPrivacyMode).toBe('local_only_no_external_dispatch');
    expect(res.retrievalMode).toBe('lexical_only_fallback');
    expect(res.usedFallbackEmbedding).toBe(true);
    expect(res.claimSupportChecked).toBe(false);
    expect(res.uncertaintyNote).toContain('lexical keyword retrieval only');

    // Ungrounded numeric claims flagged AND DOI prefix spoofing blocked!
    const verifier = new CitationVerifierService();
    const numericCheck = verifier.verifyCitations(
      'Award provides $9.5M with 94.2% success [src:opp-1]. Real DOI 10.1038/s41586-024-0001 and spoofed prefix 10.1038/s41586-024.',
      [
        {
          sourceId: 'opp-1',
          title: 'NSF Award',
          excerpt: 'Published note DOI 10.1038/s41586-024-0001.',
          sourceType: 'opportunity',
        },
      ],
    );
    expect(numericCheck.ungroundedNumericClaims).toEqual(['$9.5M', '94.2%']);
    expect(numericCheck.cleanedText).toContain('10.1038/s41586-024-0001');
    expect(numericCheck.cleanedText).toContain('[unverified DOI removed]');
    expect(numericCheck.unverifiedClaimsRemoved).toBe(1);
  });

  it('AiObservabilityService aligns gemini-embedding-001 cost rate and fails closed when cap ledger throws', async () => {
    const obs = new AiObservabilityService({
      createQueryBuilder: () => {
        throw new Error('DB timeout');
      },
    } as any);

    const cost = obs.estimateCostUsd('gemini-embedding-001', 1000, 0, true);
    expect(cost).toBeCloseTo(0.00002, 6);
    expect(obs.estimateCostUsd('gemini-embedding-001', 1000, 0, false)).toBe(0);

    const cap = await obs.isDailyCostCapReached('user-1', 1.0);
    expect(cap).toEqual({ capped: true, spentUsd: null, checkFailed: true });

    // Autocomplete must also respect fail-closed cost cap
    process.env.GEMINI_API_KEY = 'valid-test-gemini-key-12345';
    process.env.AI_DAILY_COST_CAP_USD = '0.10';
    const provider = { isConfigured: vi.fn(() => true), generateText: vi.fn() };
    const autocomplete = new LlmAutocompleteService(undefined, undefined, provider as any, obs);
    const acRes = await autocomplete.autocomplete(
      { prefix: 'quantum error', limit: 3 },
      { allowExternalAi: true, actorId: 'user-1' },
    );
    expect(provider.generateText).not.toHaveBeenCalled();
    expect(acRes.source).toBe('cambium-scholarly-rag');

    // Embedding calls must also respect fail-closed cost cap when actor/ledger missing or failing
    const embSvc = new GeminiEmbeddingService(undefined, obs);
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy as any;
    const embRes = await embSvc.generateEmbedding('test embedding query', { actorId: 'user-1' });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(embRes.isMockFallback).toBe(true);
  });

  it('AiObservabilityService avoids double-counting dual-written chat spend across ai_telemetry_events and ai_request_telemetry', async () => {
    const primaryQb = {
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      getRawOne: vi.fn().mockResolvedValue({ totalUsd: '0.35' }),
    };
    const legacyQb = {
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      getRawOne: vi.fn().mockResolvedValue({ totalUsd: '0.25' }),
    };
    const obs = new AiObservabilityService({ createQueryBuilder: () => primaryQb } as any);
    const cap = await obs.isDailyCostCapReached('user-1', 0.5, {
      legacyTelemetryRepo: { createQueryBuilder: () => legacyQb },
    });
    expect(cap.capped).toBe(false);
    expect(cap.spentUsd).toBeCloseTo(0.35, 6);
    expect(cap.checkFailed).toBe(false);

    // SQL manager path must exclude dual-written request_ids via NOT EXISTS
    const querySpy = vi.fn().mockResolvedValue([{ totalUsd: '0.10' }]);
    const obsSql = new AiObservabilityService({
      createQueryBuilder: () => primaryQb,
      manager: { query: querySpy },
    } as any);
    const sqlCap = await obsSql.isDailyCostCapReached('user-1', 0.5);
    expect(querySpy).toHaveBeenCalledWith(
      expect.stringContaining('NOT EXISTS'),
      expect.arrayContaining(['user-1']),
    );
    expect(sqlCap.spentUsd).toBeCloseTo(0.45, 6);
    expect(sqlCap.capped).toBe(false);
  });
});
