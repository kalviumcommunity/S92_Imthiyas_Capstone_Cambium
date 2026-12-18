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

    return { service, project, projectRepo, docRepo, revisionRepo, logRepo };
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
    const { service, project } = makeService();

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
  });
});
