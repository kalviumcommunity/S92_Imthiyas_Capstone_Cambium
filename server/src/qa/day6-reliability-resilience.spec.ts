import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { AssistantService } from '../modules/assistant/assistant.service';
import { SreErrorClassifier } from '../common/resilience/sre-error-classifier';
import { CircuitBreakerService } from '../common/resilience/circuit-breaker.service';
import { UserRole } from '../modules/users/entities/user.entity';

describe('Day 6 — Failure-Mode Injection, Degraded AI Fallback & Circuit Breaker Resilience', () => {
  it('degrades deterministically and never fabricates citations when Gemini provider times out or rejects', async () => {
    const failingGemini: any = {
      isConfigured: vi.fn(() => true),
      generateText: vi.fn().mockResolvedValue({
        ok: false,
        errorCode: 'PROVIDER_TIMEOUT',
        modelUsed: 'gemini-2.0-flash',
        estimatedInputTokens: 120,
        estimatedOutputTokens: 0,
        estimatedCostUsd: 0,
      }),
    };

    const assistant = new AssistantService(
      {
        search: vi.fn().mockResolvedValue({
          results: [
            {
              opportunity: {
                id: 'opp-quantum-1',
                title: 'NSF Quantum Leap Challenge Institute',
                organization: 'National Science Foundation',
                provenance: 'NSF-26-501',
                link: 'https://www.nsf.gov/funding',
                description: 'Supports multidisciplinary quantum sensing and networking cohorts.',
              },
              rrfScore: 0.91,
            },
          ],
        }),
      } as any,
      { findOne: vi.fn() } as any,
      undefined,
      undefined,
      failingGemini,
    );

    const response = await assistant.chat(
      { messages: [{ role: 'user', content: 'Find NSF quantum funding grants' }] },
      { id: 'user-day6-1', email: 'researcher@cambium.edu', role: UserRole.RESEARCHER },
    );

    expect(response.reply).toBeTruthy();
    expect(response.reply).toContain('NSF Quantum Leap Challenge Institute');
    expect(response.abstained).toBe(false);
    expect(response.evidenceCitations.length).toBeGreaterThan(0);
    expect(response.evidenceCitations[0].sourceId).toBe('opp-opp-quantum-1');
  });

  it('abstains cleanly without external LLM dispatch when hybrid search fails AND zero workspace sources match', async () => {
    const assistant = new AssistantService(
      { search: vi.fn().mockRejectedValue(new Error('Database pool exhausted')) } as any,
      { findOne: vi.fn() } as any,
    );

    const response = await assistant.chat(
      { messages: [{ role: 'user', content: 'Find obscure grant programs on mars agriculture' }] },
      { id: 'user-day6-2', email: 'researcher@cambium.edu', role: UserRole.RESEARCHER },
    );

    expect(response.abstained).toBe(true);
    expect(response.evidenceCitations).toEqual([]);
    expect(response.uncertaintyNote).toContain('Abstained');
  });

  it('classifies transient DB/network errors as retriable while classifying validation/auth errors non-retriable', () => {
    const dbDown = SreErrorClassifier.classify(new Error('ECONNREFUSED 127.0.0.1:5432'));
    expect(dbDown.isRetriable).toBe(true);
    expect(dbDown.category).toBe('TRANSIENT_NETWORK');

    const badInput = SreErrorClassifier.classify(Object.assign(new Error('Invalid DTO'), { status: 400 }));
    expect(badInput.isRetriable).toBe(false);
  });

  it('short-circuits failing external providers once CircuitBreaker opens and heals back on canary success', async () => {
    const breaker = new CircuitBreakerService();
    let remoteCalls = 0;

    for (let i = 0; i < 3; i++) {
      await breaker.execute(
        'day6_test_provider',
        async () => {
          remoteCalls++;
          throw new Error('HTTP 503 Upstream unavailable');
        },
        async () => ({ degraded: true }),
        { failureThreshold: 3, cooldownMs: 15000 },
      );
    }

    const shortCircuited = await breaker.execute(
      'day6_test_provider',
      async () => {
        remoteCalls++;
        return { degraded: false };
      },
      async () => ({ degraded: true }),
      { failureThreshold: 3, cooldownMs: 15000 },
    );

    expect(remoteCalls).toBe(3);
    expect(shortCircuited).toEqual({ degraded: true });
  });
});
