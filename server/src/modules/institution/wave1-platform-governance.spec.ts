import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { FeatureFlagService } from '../../common/config/feature-flags.service';
import { InstitutionService } from './institution.service';
import { InstitutionMembershipStatus } from './entities/institution-membership.entity';
import { UserRole } from '../users/entities/user.entity';
import { ChatGateway } from '../chat/chat.gateway';
import { ProjectsService } from '../projects/projects.service';

describe('Wave 1: Platform Contracts, Institutional Offboarding & Live WS Eviction', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('FeatureFlagService evaluates global flags and per-organization allowlists', () => {
    process.env.CAMBIUM_FLAG_AI_RAG_RERANKING = 'false';
    process.env.CAMBIUM_FLAG_ORGS_AI_RAG_RERANKING = 'org-pilot-1,org-pilot-2';

    const flags = new FeatureFlagService();
    expect(flags.isEnabled('ai_rag_reranking', { organizationId: 'org-other' })).toBe(false);
    expect(flags.isEnabled('ai_rag_reranking', { organizationId: 'org-pilot-1' })).toBe(true);
    expect(flags.listFlags('org-pilot-1').ai_rag_reranking).toBe(true);
  });

  it('InstitutionService.offboardMember revokes membership, bumps tokenVersion, removes workspaces, and disconnects WS', async () => {
    const targetUser: any = {
      id: 'user-target-1',
      organizationId: 'org-1',
      departmentId: 'dept-1',
      tokenVersion: 2,
    };
    const membership: any = {
      userId: 'user-target-1',
      organizationId: 'org-1',
      status: InstitutionMembershipStatus.ACTIVE,
      revokedAt: null,
    };

    const userRepo = {
      findOne: vi.fn().mockResolvedValue(targetUser),
      save: vi.fn(async (u) => u),
      find: vi.fn().mockResolvedValue([{ id: 'admin-1' }]),
    } as any;
    const membershipRepo = {
      findOne: vi.fn().mockResolvedValue(membership),
      save: vi.fn(async (m) => m),
    } as any;
    const projectRepo = {
      find: vi.fn().mockResolvedValue([{ id: 'proj-1' }]),
    } as any;
    const projectMemberRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    } as any;
    const chatGateway = {
      disconnectUserSessions: vi.fn().mockResolvedValue(undefined),
    } as any;

    const service = new InstitutionService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      projectRepo,
      userRepo,
      membershipRepo,
      projectMemberRepo,
      chatGateway,
    );

    const res = await service.offboardMember(
      { id: 'admin-1', role: UserRole.RD_DIRECTOR, organizationId: 'org-1' } as any,
      { userId: 'user-target-1', reason: 'Contract concluded' },
    );

    expect(res.success).toBe(true);
    expect(res.revokedWorkspacesCount).toBe(1);
    expect(targetUser.organizationId).toBeNull();
    expect(targetUser.departmentId).toBeNull();
    expect(targetUser.tokenVersion).toBe(3);
    expect(membership.status).toBe(InstitutionMembershipStatus.REVOKED);
    expect(projectMemberRepo.delete).toHaveBeenCalledTimes(1);
    expect(chatGateway.disconnectUserSessions).toHaveBeenCalledWith(
      'user-target-1',
      'institutional_offboarding',
    );
  });

  it('InstitutionService.offboardMember rejects cross-organization targets, self-offboarding, and non-admin roles', async () => {
    const userRepo = {
      findOne: vi.fn().mockResolvedValue({ id: 'user-ext', organizationId: 'org-2' }),
    } as any;

    const service = new InstitutionService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      userRepo,
    );

    await expect(
      service.offboardMember(
        { id: 'pi-1', role: UserRole.PI, organizationId: 'org-1' } as any,
        { userId: 'user-ext' },
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.offboardMember(
        { id: 'admin-1', role: UserRole.UNIVERSITY_LEADERSHIP, organizationId: 'org-1' } as any,
        { userId: 'admin-1' },
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.offboardMember(
        { id: 'admin-1', role: UserRole.UNIVERSITY_LEADERSHIP, organizationId: 'org-1' } as any,
        { userId: 'user-ext' },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('ChatGateway.revokeWorkspaceAccess evicts sockets and ProjectsService.removeMember invokes it', async () => {
    const gateway = new ChatGateway();
    const leaveMock = vi.fn();
    const emitMock = vi.fn();
    (gateway as any).server = {
      to: vi.fn(() => ({ emit: emitMock })),
      in: vi.fn(() => ({
        fetchSockets: vi.fn().mockResolvedValue([{ id: 'sock-1', leave: leaveMock }]),
      })),
    };

    await gateway.revokeWorkspaceAccess('proj-99', 'user-removed');
    expect(leaveMock).toHaveBeenCalledWith('workspace:proj-99');
    expect(leaveMock).toHaveBeenCalledWith('project:proj-99');
    expect(leaveMock).toHaveBeenCalledWith('draft:proj-99');
    expect(emitMock).toHaveBeenCalledWith(
      'workspace_access_revoked',
      expect.objectContaining({ projectId: 'proj-99' }),
    );

    const projectsService = new ProjectsService(
      { findOne: vi.fn().mockResolvedValue({ id: 'proj-99', ownerId: 'owner-1' }) } as any,
      {
        findOne: vi.fn().mockResolvedValue({ id: 'pm-1', projectId: 'proj-99', userId: 'user-removed' }),
        remove: vi.fn().mockResolvedValue(undefined),
      } as any,
      { create: vi.fn((d) => d), save: vi.fn().mockResolvedValue(undefined) } as any,
      {} as any,
      undefined,
      undefined,
      undefined,
      undefined,
      { revokeWorkspaceAccess: vi.fn().mockResolvedValue(undefined) } as any,
    );

    const result = await projectsService.removeMember('proj-99', 'owner-1', 'user-removed');
    expect(result.success).toBe(true);
    expect((projectsService as any).chatGateway.revokeWorkspaceAccess).toHaveBeenCalledWith(
      'proj-99',
      'user-removed',
    );
  });
});
