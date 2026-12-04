import {
  inviteWorkspaceMember,
  linkWorkspaceDoi,
  removeBookmarkByOpportunity,
  removeWorkspaceMember,
} from '@/lib/api';

describe('Suite 12: Core Research Workflows (Bookmarks & Workspace Collaboration APIs)', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('removeBookmarkByOpportunity issues DELETE /bookmarks/opportunity/:opportunityId and throws on error', async () => {
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({ message: 'Bookmark not found' }),
      });
    global.fetch = mockFetch as any;

    await removeBookmarkByOpportunity('opp-101');
    const [url, init] = mockFetch.mock.calls[0];
    expect(String(url)).toContain('/bookmarks/opportunity/opp-101');
    expect(init.method).toBe('DELETE');

    await expect(removeBookmarkByOpportunity('opp-missing')).rejects.toThrow('Bookmark not found');
  });

  it('inviteWorkspaceMember attaches Idempotency-Key and dispatches POST /projects/:id/members', async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        success: true,
        data: { id: 'pm-1', userId: 'u-2', creditRole: 'Co-PI', status: 'INVITED' },
      }),
    });
    global.fetch = mockFetch as any;

    const invited = await inviteWorkspaceMember('proj-uuid-1', {
      email: 'mentor2@university.edu',
      creditRole: 'Co-PI',
    });

    const [url, init] = mockFetch.mock.calls[0];
    expect(String(url)).toContain('/api/v1/projects/proj-uuid-1/members');
    expect(init.method).toBe('POST');
    expect((init.headers as Headers).get('Idempotency-Key')).toBeTruthy();
    expect(invited.userId).toBe('u-2');
  });

  it('removeWorkspaceMember dispatches DELETE and propagates authorization failure', async () => {
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({ message: 'Only the workspace owner can remove collaborators.' }),
      });
    global.fetch = mockFetch as any;

    await removeWorkspaceMember('proj-uuid-1', 'u-2');
    const [url, init] = mockFetch.mock.calls[0];
    expect(String(url)).toContain('/api/v1/projects/proj-uuid-1/members/u-2');
    expect(init.method).toBe('DELETE');

    await expect(removeWorkspaceMember('proj-uuid-1', 'u-3')).rejects.toThrow(
      'Only the workspace owner can remove collaborators.',
    );
  });

  it('linkWorkspaceDoi dispatches POST /projects/:id/link-doi', async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ success: true, data: { doi: '10.1038/s41586-026-0001-x' } }),
    });
    global.fetch = mockFetch as any;

    const out = await linkWorkspaceDoi('proj-uuid-1', '10.1038/s41586-026-0001-x');
    const [url, init] = mockFetch.mock.calls[0];
    expect(String(url)).toContain('/api/v1/projects/proj-uuid-1/link-doi');
    expect(init.method).toBe('POST');
    expect(out.doi).toBe('10.1038/s41586-026-0001-x');
  });
});
