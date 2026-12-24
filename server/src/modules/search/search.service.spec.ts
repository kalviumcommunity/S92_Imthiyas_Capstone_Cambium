import { describe, it, expect, vi } from 'vitest';
import { SearchService } from './search.service';

describe('SearchService (Permission-Aware Cross-Platform Discovery)', () => {
  it('short-circuits queries shorter than 2 characters without querying DB', async () => {
    const dataSource = { query: vi.fn() } as any;
    const service = new SearchService(dataSource);
    const res = await service.search({ id: 'u-1', role: 'Researcher' } as any, 'a');
    expect(res.results.opportunities).toEqual([]);
    expect(dataSource.query).not.toHaveBeenCalled();
  });

  it('scopes workspace, document, and message queries strictly to caller identity and active shares', async () => {
    const dataSource = { query: vi.fn().mockResolvedValue([]) } as any;
    const service = new SearchService(dataSource);
    await service.search(
      { id: 'caller-uuid', role: 'Researcher' } as any,
      'quantum',
      ['workspaces', 'documents', 'messages'],
      5,
    );
    expect(dataSource.query).toHaveBeenCalledTimes(3);

    const wsSql = dataSource.query.mock.calls[0][0];
    expect(wsSql).toContain('rs.revoked_at IS NULL');
    expect(wsSql).toContain("pm.status = 'ACCEPTED'");

    const docSql = dataSource.query.mock.calls[1][0];
    expect(docSql).toContain('rs.revoked_at IS NULL');

    const msgParams = dataSource.query.mock.calls[2][1];
    expect(msgParams[1]).toBe('dm:caller-uuid__%');
    expect(msgParams[2]).toBe('dm:%__caller-uuid');
  });
});
