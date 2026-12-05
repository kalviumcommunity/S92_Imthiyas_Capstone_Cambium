import { describe, it, expect, beforeEach } from 'vitest';
import { GeminiEmbeddingService } from './gemini-embedding.service';

describe('GeminiEmbeddingService', () => {
  let service: GeminiEmbeddingService;

  beforeEach(() => {
    service = new GeminiEmbeddingService();
  });

  it('should generate a 768-dimensional normalized vector using deterministic fallback', async () => {
    const text = 'Quantum Key Distribution for Critical Infrastructure';
    const result = await service.generateEmbedding(text);

    expect(result.dimension).toBe(768);
    expect(result.embedding.length).toBe(768);

    // Verify L2 norm is approximately 1.0 (unit sphere)
    const normSq = result.embedding.reduce((sum, val) => sum + val * val, 0);
    const norm = Math.sqrt(normSq);
    expect(norm).toBeCloseTo(1.0, 1);
  });

  it('should generate identical vectors for identical inputs (deterministic property)', async () => {
    const text = 'CRISPR Cas13 programmable RNA editing';
    const res1 = await service.generateEmbedding(text);
    const res2 = await service.generateEmbedding(text);

    expect(res1.embedding).toEqual(res2.embedding);
  });

  it('should generate batch embeddings correctly', async () => {
    const texts = ['Topic A', 'Topic B', 'Topic C'];
    const results = await service.generateBatchEmbeddings(texts, 2);

    expect(results.length).toBe(3);
    expect(results[0].embedding.length).toBe(768);
  });

  it('should degrade safely to deterministic fallback on malformed Gemini vector or API error', async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevFetch = global.fetch;
    process.env.GEMINI_API_KEY = 'valid-looking-gemini-test-key-12345';

    try {
      global.fetch = (async () => ({
        ok: true,
        json: async () => ({ embedding: { values: [NaN, 1, 2] } }),
      })) as any;

      const malformedRes = await service.generateEmbedding('Graph spectral methods');
      expect(malformedRes.dimension).toBe(768);
      expect(malformedRes.isMockFallback).toBe(true);
      expect(malformedRes.embedding.every(Number.isFinite)).toBe(true);

      global.fetch = (async () => {
        throw new Error('network timeout');
      }) as any;

      const timeoutRes = await service.generateEmbedding('Quantum error correction');
      expect(timeoutRes.dimension).toBe(768);
      expect(timeoutRes.isMockFallback).toBe(true);
    } finally {
      process.env.GEMINI_API_KEY = prevKey;
      global.fetch = prevFetch;
    }
  });
});
