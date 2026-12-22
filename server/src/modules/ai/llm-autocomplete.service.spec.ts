import { describe, it, expect, beforeEach } from 'vitest';
import { LlmAutocompleteService } from './llm-autocomplete.service';

describe('LlmAutocompleteService', () => {
  let service: LlmAutocompleteService;

  beforeEach(() => {
    service = new LlmAutocompleteService();
  });

  it('should return empty result for blank or whitespace-only prefix', async () => {
    const res = await service.autocomplete({ prefix: '   ' });
    expect(res.prefix).toBe('');
    expect(res.completion).toBe('');
    expect(res.suggestions).toEqual([]);
  });

  it('should generate relevant scholarly suggestions for search prefix', async () => {
    const res = await service.autocomplete({
      prefix: 'quantum error',
      mode: 'search',
      limit: 3,
    });

    expect(res.prefix).toBe('quantum error');
    expect(res.suggestions.length).toBeGreaterThan(0);
    expect(res.suggestions.length).toBeLessThanOrEqual(3);
    expect(res.completion.length).toBeGreaterThan(0);
    expect(res.model).toBeDefined();
    expect(res.latencyMs).toBeGreaterThanOrEqual(0);

    // Verify first suggestion matches academic domain
    const hasMatch = res.suggestions.some((s) =>
      s.toLowerCase().includes('quantum')
    );
    expect(hasMatch).toBe(true);
  });

  it('should generate academic copilot sentence continuations', async () => {
    const res = await service.autocomplete({
      prefix: 'The primary objective of this investigation',
      mode: 'copilot',
      limit: 2,
    });

    expect(res.suggestions.length).toBeGreaterThan(0);
    expect(res.completion.length).toBeGreaterThan(0);
    expect(res.suggestions[0]).toContain('The primary objective of this investigation');
  });

  it('should dynamically generate plausible completions for unknown novel terms', async () => {
    const res = await service.autocomplete({
      prefix: 'synthetic-nano-bio-computation',
      mode: 'search',
      limit: 4,
    });

    expect(res.suggestions.length).toBe(4);
    expect(res.suggestions[0]).toContain('synthetic-nano-bio-computation');
    expect(res.completion.length).toBeGreaterThan(0);
  });

  it('should strip markdown JSON fences from Gemini responses and bound limit', async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevFetch = global.fetch;
    process.env.GEMINI_API_KEY = 'valid-looking-gemini-test-key-12345';

    try {
      global.fetch = (async () => ({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: '```json\n{"completion":" in lattice cryptography","suggestions":["post-quantum key exchange in lattice cryptography","post-quantum signature schemes","extra-3"]}\n```',
                  },
                ],
              },
            },
          ],
        }),
      })) as any;

      const res = await service.autocomplete({
        prefix: 'post-quantum key exchange',
        mode: 'search',
        limit: 2,
      });

      expect(res.source).toBe(res.model);
      expect(res.source).not.toBe('cambium-scholarly-rag');
      expect(res.completion).toBe(' in lattice cryptography');
      expect(res.suggestions).toHaveLength(2);
    } finally {
      process.env.GEMINI_API_KEY = prevKey;
      global.fetch = prevFetch;
    }
  });

  it('should reject malformed or schema-invalid LLM JSON and degrade cleanly to local corpus', async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevFetch = global.fetch;
    process.env.GEMINI_API_KEY = 'valid-looking-gemini-test-key-12345';

    try {
      global.fetch = (async () => ({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: '{"suggestions":[123,null,""]}' }],
              },
            },
          ],
        }),
      })) as any;

      const res = await service.autocomplete({
        prefix: 'quantum',
        mode: 'search',
        limit: 2,
      });

      expect(res.source).toBe('cambium-scholarly-rag');
      expect(res.suggestions.length).toBeGreaterThan(0);
    } finally {
      process.env.GEMINI_API_KEY = prevKey;
      global.fetch = prevFetch;
    }
  });
});
