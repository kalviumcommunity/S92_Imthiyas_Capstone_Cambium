import { describe, it, expect, vi, afterEach } from 'vitest';
import { Client } from 'pg';
import { fetchWithRetry, sanitizeHttpUrl } from '../ingestion/crawlers/crawler-http.util';
import { IngestionService } from '../ingestion/ingestion.service';
import { OpportunityType } from '../opportunities/entities/research-opportunity.entity';
import { GeminiProviderService } from './gemini-provider.service';
import { DocumentRetrievalService } from './document-retrieval.service';
import { CitationVerifierService } from '../assistant/citation-verifier.service';
import { AiAutocompleteController } from './ai-autocomplete.controller';
import { LlmAutocompleteService } from './llm-autocomplete.service';

describe('WS4 — AI, RAG, Ingestion & Evaluation Regressions (EW-401..EW-405)', () => {
  const originalFetch = global.fetch;
  const originalEnv = { ...process.env };

  afterEach(() => {
    global.fetch = originalFetch;
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('EW-401: sanitizeHttpUrl rejects javascript:/data: schemes and accepts http:/https:', () => {
    expect(sanitizeHttpUrl('javascript:alert(1)', 'https://fallback.org')).toBe('https://fallback.org');
    expect(sanitizeHttpUrl('data:text/html,<script>', 'https://fallback.org')).toBe('https://fallback.org');
    expect(sanitizeHttpUrl('https://doi.org/10.1000/xyz', 'https://fallback.org')).toBe(
      'https://doi.org/10.1000/xyz',
    );
  });

  it('EW-401: fetchWithRetry honors 429 Retry-After and succeeds on bounded retry', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: { get: () => '0' },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
      });
    global.fetch = fetchMock as any;

    const res = await fetchWithRetry('https://example.org/api', { method: 'GET' }, { maxRetries: 2 });
    expect(res?.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('EW-401: IngestionService refuses to persist isFallback rows in production unless opted in', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.ALLOW_FALLBACK_SEED;

    const save = vi.fn();
    const svc = new IngestionService(
      { findOne: vi.fn(), create: vi.fn(), save } as any,
      { find: vi.fn().mockResolvedValue([]), create: vi.fn(), save: vi.fn() } as any,
      { generateEmbedding: vi.fn() } as any,
      {
        crawl: vi.fn().mockResolvedValue([
          {
            title: 'Synthetic NSF Demo',
            organization: 'NSF',
            type: OpportunityType.GRANT,
            description: 'Demo row',
            link: 'https://www.grants.gov',
            tags: [],
            isFallback: true,
          },
        ]),
      } as any,
      { crawl: vi.fn().mockResolvedValue([]) } as any,
      { crawl: vi.fn().mockResolvedValue([]) } as any,
      { crawl: vi.fn().mockResolvedValue([]) } as any,
      { crawl: vi.fn().mockResolvedValue([]) } as any,
      { registerProcessor: vi.fn(), addIngestionJob: vi.fn(), getMetrics: vi.fn() } as any,
    );

    const res = await svc.crawlAndIngest('grants_gov', 1);
    expect(res.newlyIngested).toBe(0);
    expect(res.skippedFallbacks).toBe(1);
    expect(save).not.toHaveBeenCalled();
  });

  it('EW-402: DocumentRetrievalService falls back to ACL-scoped in-memory cosine ranking when vector SQL fails', async () => {
    const qb: any = {
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      setParameter: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      getRawAndEntities: vi.fn().mockRejectedValueOnce(new Error('operator does not exist: vector <=>')),
      getMany: vi.fn().mockResolvedValueOnce([
        {
          id: 'c1',
          contentHash: 'h1',
          embedding: new Array(768).fill(0.01),
          embeddingModel: 'gemini-embedding-001',
          embeddingVersion: 'v1-768d',
          embeddingSpaceStatus: 'active_verified_model',
          title: 'Matched Chunk',
          content: 'quantum error correction',
        },
      ]),
    };

    const fakeEmbedding = {
      generateEmbedding: vi.fn().mockResolvedValue({
        embedding: new Array(768).fill(0.01),
        dimension: 768,
        model: 'gemini-embedding-001',
        embeddingVersion: 'v1-768d',
        isMockFallback: false,
      }),
    };

    const svc = new DocumentRetrievalService(
      { createQueryBuilder: vi.fn(() => qb) } as any,
      fakeEmbedding as any,
    );
    const out = await svc.retrieveAuthorizedChunks({
      query: 'quantum error',
      caller: { id: 'u1', organizationId: 'org-1' },
      topK: 2,
    });

    expect(out.chunks.length).toBe(1);
    expect(out.chunks[0].chunk.id).toBe('c1');
    expect(out.retrievalMode).toBe('hybrid');
    expect(out.usedFallbackEmbedding).toBe(false);
    expect(qb.orderBy).toHaveBeenCalledWith('chunk.createdAt', 'DESC');
  });

  it('EW-403: GeminiProviderService returns EMPTY_OR_BLOCKED_RESPONSE on SAFETY block and uses usageMetadata tokens', async () => {
    process.env.GEMINI_API_KEY = 'valid-test-gemini-key-123456';
    const provider = new GeminiProviderService();

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        candidates: [{ finishReason: 'SAFETY', content: { parts: [{ text: '' }] } }],
      }),
    }) as any;
    const blocked = await provider.generateText({ task: 'autocomplete', prompt: 'quantum' });
    expect(blocked.ok).toBe(false);
    expect(blocked.errorCode).toBe('EMPTY_OR_BLOCKED_RESPONSE');

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'hello' }] } }],
        usageMetadata: { promptTokenCount: 42, candidatesTokenCount: 9 },
      }),
    }) as any;
    const okRes = await provider.generateText({ task: 'autocomplete', prompt: 'quantum' });
    expect(okRes.ok).toBe(true);
    expect(okRes.estimatedInputTokens).toBe(42);
    expect(okRes.estimatedOutputTokens).toBe(9);
  });

  it('EW-403: GeminiProviderService opens circuit breaker after 5 consecutive failures', async () => {
    process.env.GEMINI_API_KEY = 'valid-test-gemini-key-123456';
    const provider = new GeminiProviderService();
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    global.fetch = fetchMock as any;

    for (let i = 0; i < 5; i++) {
      const res = await provider.generateText({ task: 'autocomplete', prompt: 'q' });
      expect(res.ok).toBe(false);
    }
    const callsBeforeOpen = fetchMock.mock.calls.length;
    const shortCircuit = await provider.generateText({ task: 'autocomplete', prompt: 'q' });
    expect(shortCircuit.errorCode).toBe('PROVIDER_CIRCUIT_OPEN');
    expect(fetchMock.mock.calls.length).toBe(callsBeforeOpen);
  });

  it('EW-404: CitationVerifierService flags ungrounded numeric claims & AiAutocompleteController fails closed without PrivacyService', async () => {
    const verifier = new CitationVerifierService();
    const vRes = verifier.verifyCitations(
      'Award ceiling is $5,000,000 with 99% success rate [src:opp-1].',
      [
        {
          sourceId: 'opp-1',
          title: 'Grant with $500,000 ceiling',
          sourceType: 'opportunity',
          excerpt: 'Ceiling $500,000.',
        },
      ],
    );
    expect(vRes.ungroundedNumericClaims).toContain('$5,000,000');
    expect(vRes.ungroundedNumericClaims).toContain('99%');

    process.env.GEMINI_API_KEY = 'valid-test-gemini-key-123456';
    const mockFetch = vi.fn();
    global.fetch = mockFetch as any;
    const ctrl = new AiAutocompleteController(new LlmAutocompleteService(), undefined);
    const autoRes = await ctrl.getAutocomplete(
      { prefix: 'quantum', mode: 'search', limit: 2 },
      { id: 'u1' } as any,
    );
    expect(mockFetch).not.toHaveBeenCalled();
    expect(autoRes.source).toBe('cambium-scholarly-rag');
  });

  it('EW-405: IngestionService.archiveExpiredOpportunities runs parameterized archival update', async () => {
    const execute = vi.fn().mockResolvedValue({ affected: 3 });
    const qb: any = {
      update: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      execute,
    };
    const svc = new IngestionService(
      { createQueryBuilder: vi.fn(() => qb) } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { registerProcessor: vi.fn() } as any,
    );
    const out = await svc.archiveExpiredOpportunities(new Date('2026-12-22T00:00:00Z'));
    expect(out.archivedCount).toBe(3);
    expect(qb.set).toHaveBeenCalledWith({ isArchived: true });
  });
});

describe.runIf(Boolean(process.env.DATABASE_URL))(
  'WS4 PG16 Live Evaluation Check (EW-404)',
  () => {
    it('verifies plainto_tsquery and document_chunks table exist on live PostgreSQL 16', async () => {
      const client = new Client({ connectionString: process.env.DATABASE_URL });
      await client.connect();
      try {
        const res = await client.query(
          `SELECT to_tsvector('english', 'Quantum Error Correction Grant') @@ plainto_tsquery('english', 'quantum error') AS matched,
                  to_regclass('public.document_chunks') IS NOT NULL AS has_chunks,
                  to_regclass('public.ai_telemetry_events') IS NOT NULL AS has_telemetry`,
        );
        expect(res.rows[0].matched).toBe(true);
        expect(res.rows[0].has_chunks).toBe(true);
      } finally {
        await client.end();
      }
    });
  },
);
