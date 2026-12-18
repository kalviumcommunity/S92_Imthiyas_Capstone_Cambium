import { describe, it, expect, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { IngestionService, extractCanonicalIdentifier } from './ingestion.service';
import { BookmarksService } from '../bookmarks/bookmarks.service';
import { OpportunityType } from '../opportunities/entities/research-opportunity.entity';

describe('Wave 2: Research Data Provenance, Canonical Deduplication & Saved Searches', () => {
  it('extractCanonicalIdentifier normalizes DOIs, arXiv IDs, and URLs cleanly', () => {
    expect(
      extractCanonicalIdentifier({ link: 'https://doi.org/10.1038/S41586-024-0001.' }),
    ).toBe('doi:10.1038/s41586-024-0001');
    expect(
      extractCanonicalIdentifier({ link: 'https://arxiv.org/abs/2501.12345v2' }),
    ).toBe('arxiv:2501.12345v2');
    expect(
      extractCanonicalIdentifier({ link: 'https://grants.gov/search-results-detail/350123/?utm=1' }),
    ).toBe('url:grants.gov/search-results-detail/350123');
  });

  it('IngestionService deduplicates by canonical DOI and updates lastVerifiedAt on duplicates', async () => {
    const existingRecord: any = {
      id: 'opp-existing-1',
      title: 'Existing Quantum Biology Call',
      organization: 'NSF',
      canonicalIdentifier: 'doi:10.1038/s41586-024-0001',
      lastVerifiedAt: null,
    };

    const oppRepo = {
      findOne: vi
        .fn()
        .mockResolvedValueOnce(existingRecord)
        .mockResolvedValueOnce(null),
      create: vi.fn((d) => ({ id: 'opp-new-2', ...d })),
      save: vi.fn(async (entity) => entity),
    } as any;
    const tagRepo = {
      findOne: vi.fn().mockResolvedValue({ id: 'tag-1', name: 'quantum' }),
    } as any;
    const embeddingSvc = {
      generateEmbedding: vi.fn().mockResolvedValue({ embedding: new Array(768).fill(0.01) }),
    } as any;
    const openAlexCrawler = {
      crawl: vi.fn().mockResolvedValue([
        {
          title: 'Slightly Renamed Quantum Biology Paper',
          organization: 'Nature',
          type: OpportunityType.PAPER,
          description: 'Duplicate DOI record',
          link: 'https://doi.org/10.1038/s41586-024-0001',
          tags: [],
        },
        {
          title: 'Novel Cryo-EM Dataset Grant',
          organization: 'NIH',
          type: OpportunityType.GRANT,
          description: 'Fresh grant opportunity',
          link: 'https://doi.org/10.1093/nar/gkaf001',
          tags: ['quantum'],
        },
      ]),
    } as any;

    const emptyCrawler = { crawl: vi.fn().mockResolvedValue([]) } as any;
    const ingestion = new IngestionService(
      oppRepo,
      tagRepo,
      embeddingSvc,
      emptyCrawler,
      openAlexCrawler,
      emptyCrawler,
      emptyCrawler,
      emptyCrawler,
      { registerProcessor: vi.fn() } as any,
    );

    const res = await ingestion.crawlAndIngest('openalex', 5);
    expect(res.totalDiscovered).toBe(2);
    expect(res.skippedDuplicates).toBe(1);
    expect(res.newlyIngested).toBe(1);
    expect(existingRecord.lastVerifiedAt).toBeInstanceOf(Date);
    expect(oppRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        canonicalIdentifier: 'doi:10.1093/nar/gkaf001',
        provenance: 'OPENALEX',
        isArchived: false,
      }),
    );
  });

  it('BookmarksService manages caller-scoped saved searches and blocks cross-user deletion', async () => {
    const savedRow = {
      id: 'ss-1',
      userId: 'user-a',
      name: 'Quantum Grants',
      query: 'quantum error correction',
      filters: { type: 'Grant' },
      alertFrequency: 'WEEKLY',
    };

    const savedSearchRepo = {
      create: vi.fn((d) => ({ id: 'ss-1', ...d })),
      save: vi.fn(async (d) => d),
      find: vi.fn().mockResolvedValue([savedRow]),
      findOne: vi.fn().mockResolvedValue(savedRow),
      remove: vi.fn().mockResolvedValue(undefined),
    } as any;

    const service = new BookmarksService({} as any, savedSearchRepo);
    const created = await service.createSavedSearch('user-a', {
      name: 'Quantum Grants',
      query: 'quantum error correction',
      filters: { type: 'Grant' },
      alertFrequency: 'WEEKLY',
    });
    expect(created.success).toBe(true);
    expect(created.data.canonicalIdentifier).toBeUndefined();

    const list = await service.listSavedSearches('user-a');
    expect(list.count).toBe(1);

    await expect(service.removeSavedSearch('ss-1', 'user-b')).rejects.toThrow(ForbiddenException);
    const removed = await service.removeSavedSearch('ss-1', 'user-a');
    expect(removed.success).toBe(true);
  });
});
