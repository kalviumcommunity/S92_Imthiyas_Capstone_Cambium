import { describe, it, expect, vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { ProjectsService } from './projects.service';

describe('Wave 4: Collaborative Workspace Documents, Optimistic Concurrency & Ownership Transfer', () => {
  function makeService(overrides: {
    project?: any;
    member?: any;
    doc?: any;
  } = {}) {
    const project = overrides.project ?? {
      id: 'proj-1',
      title: 'Quantum Biology Consortium',
      ownerId: 'owner-1',
      visibility: 'PRIVATE',
    };
    const projectRepo = {
      findOne: vi.fn().mockResolvedValue(project),
      save: vi.fn(async (p) => p),
    } as any;
    const memberRepo = {
      findOne: vi.fn().mockResolvedValue(
        overrides.member === undefined
          ? { id: 'pm-1', projectId: 'proj-1', userId: 'collab-2', status: 'ACCEPTED' }
          : overrides.member,
      ),
      find: vi.fn().mockResolvedValue([]),
      save: vi.fn(async (d) => d),
    } as any;
    const logRepo = {
      create: vi.fn((d) => d),
      save: vi.fn(async (d) => d),
    } as any;
    const docRepo = {
      create: vi.fn((d) => ({ id: 'doc-1', ...d })),
      save: vi.fn(async (d) => d),
      findOne: vi.fn().mockResolvedValue(overrides.doc ?? null),
      find: vi.fn().mockResolvedValue(overrides.doc ? [overrides.doc] : []),
    } as any;
    const revisionRepo = {
      create: vi.fn((d) => ({ id: 'rev-1', ...d })),
      save: vi.fn(async (d) => d),
      find: vi.fn().mockResolvedValue([]),
    } as any;

    const service = new ProjectsService(
      projectRepo,
      memberRepo,
      logRepo,
      { findOne: vi.fn() } as any,
      undefined,
      undefined,
      undefined,
      undefined,
      { broadcastWorkspaceUpdated: vi.fn() } as any,
      undefined,
      docRepo,
      revisionRepo,
    );

    return { service, project, projectRepo, memberRepo, docRepo, revisionRepo, logRepo };
  }

  it('creates a versioned workspace document and records initial v1 revision', async () => {
    const { service, docRepo, revisionRepo } = makeService();
    const res = await service.createWorkspaceDocument('proj-1', 'owner-1', {
      title: 'Specific Aims Draft',
      docType: 'PROPOSAL',
      content: 'Aim 1: Fault-tolerant surface codes.',
    });

    expect(res.success).toBe(true);
    expect(res.data.version).toBe(1);
    expect(docRepo.save).toHaveBeenCalledTimes(1);
    expect(revisionRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ version: 1, title: 'Specific Aims Draft' }),
    );
  });

  it('enforces optimistic concurrency on updateWorkspaceDocument and throws 409 Conflict on stale expectedVersion', async () => {
    const existingDoc = {
      id: 'doc-1',
      projectId: 'proj-1',
      title: 'Protocol v3',
      content: 'Latest server content v3',
      version: 3,
      lastEditedBy: 'collab-2',
    };
    const { service, docRepo, revisionRepo } = makeService({ doc: existingDoc });

    await expect(
      service.updateWorkspaceDocument('proj-1', 'doc-1', 'owner-1', {
        content: 'Stale overwrite attempt',
        expectedVersion: 2,
      }),
    ).rejects.toThrow(ConflictException);

    const updated = await service.updateWorkspaceDocument('proj-1', 'doc-1', 'owner-1', {
      content: 'Merged v4 content',
      expectedVersion: 3,
      changeSummary: 'Merged reviewer feedback',
    });

    expect(updated.success).toBe(true);
    expect(updated.data.version).toBe(4);
    expect(docRepo.save).toHaveBeenCalledTimes(1);
    expect(revisionRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ version: 4, changeSummary: 'Merged reviewer feedback' }),
    );
  });

  it('transfers workspace ownership only from current owner to an accepted collaborator', async () => {
    const { service, project, memberRepo } = makeService();

    await expect(
      service.transferOwnership('proj-1', 'collab-2', 'owner-1'),
    ).rejects.toThrow(ForbiddenException);

    const nonMemberSetup = makeService({ member: null });
    await expect(
      nonMemberSetup.service.transferOwnership('proj-1', 'owner-1', 'stranger-9'),
    ).rejects.toThrow(BadRequestException);

    const transferred = await service.transferOwnership('proj-1', 'owner-1', 'collab-2');
    expect(transferred.success).toBe(true);
    expect(transferred.newOwnerId).toBe('collab-2');
    expect(project.ownerId).toBe('collab-2');
    expect(memberRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'collab-2', creditRole: 'Lead PI' }),
    );
  });

  it('CAN-09: executes atomic conditional UPDATE inside transaction so concurrent expectedVersion race yields one 200 and one 409', async () => {
    let dbVersion = 1;
    let dbTitle = 'Draft v1';
    let dbContent = 'Initial';
    const revisions: any[] = [];

    const txManager = {
      query: vi.fn(async (sql: string, params: any[]) => {
        if (sql.includes('UPDATE public.workspace_documents')) {
          const [, , expectedVersion, nextTitle, nextContent, userId] = params;
          if (dbVersion !== expectedVersion) {
            return [];
          }
          dbVersion += 1;
          if (nextTitle) dbTitle = nextTitle;
          dbContent = nextContent;
          return [
            {
              id: 'doc-1',
              project_id: 'proj-1',
              title: dbTitle,
              doc_type: 'MANUSCRIPT',
              content: dbContent,
              version: dbVersion,
              last_edited_by: userId,
              created_at: new Date(),
              updated_at: new Date(),
            },
          ];
        }
        return [{ id: 'doc-1', title: dbTitle, content: dbContent, version: dbVersion }];
      }),
      getRepository: vi.fn(() => ({
        create: (d: any) => d,
        save: async (d: any) => {
          if (d.documentId) revisions.push(d);
          return d;
        },
      })),
    };

    const dataSource = {
      transaction: vi.fn(async (cb: any) => cb(txManager)),
    } as any;

    const projectRepo = {
      findOne: vi.fn().mockResolvedValue({
        id: 'proj-1',
        title: 'Quantum Lab',
        ownerId: 'owner-1',
        visibility: 'PRIVATE',
        members: [],
      }),
    } as any;
    const memberRepo = { findOne: vi.fn(), find: vi.fn().mockResolvedValue([]) } as any;
    const logRepo = { create: (d: any) => d, save: async (d: any) => d } as any;
    const docRepo = { findOne: vi.fn(), save: vi.fn() } as any;
    const revRepo = { create: (d: any) => d, save: vi.fn() } as any;

    const txService = new ProjectsService(
      projectRepo,
      memberRepo,
      logRepo,
      { findOne: vi.fn() } as any,
      undefined,
      undefined,
      undefined,
      undefined,
      { broadcastWorkspaceUpdated: vi.fn() } as any,
      dataSource,
      docRepo,
      revRepo,
    );

    const outcomes = await Promise.allSettled([
      txService.updateWorkspaceDocument('proj-1', 'doc-1', 'owner-1', {
        content: 'Writer A edit',
        expectedVersion: 1,
      }),
      txService.updateWorkspaceDocument('proj-1', 'doc-1', 'owner-1', {
        content: 'Writer B edit',
        expectedVersion: 1,
      }),
    ]);

    const fulfilled = outcomes.filter((o) => o.status === 'fulfilled');
    const rejected = outcomes.filter((o) => o.status === 'rejected') as PromiseRejectedResult[];

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(ConflictException);
    expect(revisions).toHaveLength(1);
    expect(revisions[0].version).toBe(2);
  });

  it('S1-BE-10: transferOwnership rejects expired or revoked target membership', async () => {
    const expiredSetup = makeService({
      member: {
        id: 'pm-exp',
        projectId: 'proj-1',
        userId: 'collab-exp',
        status: 'ACCEPTED',
        revokedAt: null,
        expiresAt: new Date(Date.now() - 5000),
      },
    });
    await expect(
      expiredSetup.service.transferOwnership('proj-1', 'owner-1', 'collab-exp'),
    ).rejects.toThrow(BadRequestException);

    const revokedSetup = makeService({
      member: {
        id: 'pm-rev',
        projectId: 'proj-1',
        userId: 'collab-rev',
        status: 'ACCEPTED',
        revokedAt: new Date(),
        expiresAt: null,
      },
    });
    await expect(
      revokedSetup.service.transferOwnership('proj-1', 'owner-1', 'collab-rev'),
    ).rejects.toThrow(BadRequestException);
  });
});
