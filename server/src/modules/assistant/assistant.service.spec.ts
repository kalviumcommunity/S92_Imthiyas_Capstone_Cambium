import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AssistantService } from './assistant.service';

describe('AssistantService (Day 12 AI Reliability & Prompt-Safety Regression Suite)', () => {
  let service: AssistantService;
  let mockHybridSearch: any;
  let mockOppService: any;
  const originalEnvKey = process.env.GEMINI_API_KEY;
  const originalFetch = global.fetch;

  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    mockHybridSearch = {
      search: vi.fn().mockResolvedValue({
        results: [
          {
            opportunity: {
              id: 'opp-1',
              title: 'NSF SaTC Cyber Grant',
              organization: 'National Science Foundation',
              type: 'Grant',
            },
            rrfScore: 0.0321,
          },
        ],
      }),
    };
    mockOppService = {
      findOne: vi.fn().mockResolvedValue({
        data: { title: 'NSF SaTC Cyber Grant', organization: 'NSF' },
      }),
    };
    service = new AssistantService(mockHybridSearch, mockOppService);
  });

  afterEach(() => {
    if (originalEnvKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalEnvKey;
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('executes grant hybrid search and eligibility tools in grounded fallback mode without GEMINI_API_KEY', async () => {
    const res = await service.chat({
      messages: [
        { role: 'user', content: 'Am I eligible for this NSF grant call?' },
      ],
      context: {
        userProfile: { institution: 'MIT', careerStage: 'Postdoc' },
        opportunityId: 'opp-1',
      },
    });

    expect(mockHybridSearch.search).toHaveBeenCalledTimes(1);
    expect(res.toolCallsExecuted.map((t) => t.name)).toEqual([
      'search_opportunities',
      'verify_eligibility',
    ]);
    expect(res.evidenceCitations?.[0].title).toBe('NSF SaTC Cyber Grant');
    expect(res.reply).toContain('NSF SaTC Cyber Grant');
  });

  it('wraps untrusted snippets in delimiter tags and bounds length when calling Gemini', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSyTestDummyKeyForVitestVerification12345';
    const oversizedSnippet = 'A'.repeat(5000);
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          { content: { parts: [{ text: 'Grounded methodology critique output.' }] } },
        ],
      }),
    });
    global.fetch = mockFetch as any;

    const res = await service.chat({
      messages: [{ role: 'user', content: 'Audit my study design' }],
      context: {
        persona: 'Methodology Auditor',
        documentSnippet: oversizedSnippet,
      },
    });

    expect(res.reply).toBe('Grounded methodology critique output.');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [, init] = mockFetch.mock.calls[0];
    const body = JSON.parse(init.body);
    const promptText: string = body.contents[0].parts[0].text;
    expect(promptText).toContain('<untrusted_source_data>');
    expect(promptText).toContain('</untrusted_source_data>');
    const innerSnippet = promptText.match(/<untrusted_source_data>\n([\s\S]*?)\n<\/untrusted_source_data>/)?.[1] || '';
    expect(innerSnippet).toContain('A'.repeat(3500));
    expect(innerSnippet).not.toContain('A'.repeat(3501));
    expect(init.signal).toBeDefined();
  });

  it('degrades gracefully to local hybrid synthesis when upstream Gemini models fail', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSyTestDummyKeyForVitestVerification12345';
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ error: 'Service unavailable' }),
    });
    global.fetch = mockFetch as any;

    const res = await service.chat({
      messages: [{ role: 'user', content: 'Find Horizon grant opportunities' }],
    });

    expect(mockFetch.mock.calls.length).toBeGreaterThanOrEqual(2); // tries gemini-2.0-flash and fallback gemini-1.5-flash with bounded retry
    expect(res.reply).toContain('NSF SaTC Cyber Grant');
    expect(res.evidenceCitations).toHaveLength(1);
  });

  it('streamChat yields progressive SSE frames ending with done=true metadata', async () => {
    const frames: any[] = [];
    for await (const frame of service.streamChat({
      messages: [{ role: 'user', content: 'Summarize grant call' }],
    })) {
      frames.push(JSON.parse(frame.data));
    }

    expect(frames.length).toBeGreaterThan(1);
    const last = frames[frames.length - 1];
    expect(last.done).toBe(true);
    expect(Array.isArray(last.toolCalls)).toBe(true);
  });

  it('CAN-03: excludes INVITED, DECLINED, REVOKED, and EXPIRED memberships from RAG workspace scope', async () => {
    const mockMemberRepo = {
      find: vi.fn().mockResolvedValueOnce([
        { projectId: 'ws-active', status: 'ACCEPTED', revokedAt: null, expiresAt: null },
        { projectId: 'ws-invited', status: 'INVITED', revokedAt: null, expiresAt: null },
        { projectId: 'ws-declined', status: 'DECLINED', revokedAt: null, expiresAt: null },
        { projectId: 'ws-revoked', status: 'ACCEPTED', revokedAt: new Date(), expiresAt: null },
        { projectId: 'ws-expired', status: 'ACCEPTED', revokedAt: null, expiresAt: new Date(Date.now() - 10_000) },
      ]),
    } as any;
    const mockDocRetrieval = {
      retrieveAuthorizedChunks: vi.fn().mockResolvedValue({ chunks: [], latencyMs: 1 }),
    } as any;
    const ragService = new AssistantService(
      mockHybridSearch,
      mockOppService,
      undefined,
      undefined,
      undefined,
      mockDocRetrieval,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      mockMemberRepo,
    );

    await ragService.chat(
      { messages: [{ role: 'user', content: 'Summarize my workspace notes' }] },
      { id: 'user-1', role: 'Researcher' } as any,
    );

    expect(mockDocRetrieval.retrieveAuthorizedChunks).toHaveBeenCalledWith(
      expect.objectContaining({ memberWorkspaceIds: ['ws-active'] }),
    );
  });
});
