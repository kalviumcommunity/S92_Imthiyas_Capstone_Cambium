import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  AuthorizationPolicyService,
  Permission,
} from './authorization-policy.service';
import { PolicyGuard } from './guards/policy.guard';
import { UserAccountStatus, UserRole } from '../users/entities/user.entity';
import { InstitutionMembershipStatus } from '../institution/entities/institution-membership.entity';
import { ProjectMemberStatus } from '../projects/entities/project-member.entity';

describe('Adversarial RBAC, Session Lifecycle & PolicyGuard Enforcement', () => {
  let mockUserRepo: any;
  let mockInstMembershipRepo: any;
  let mockProjectRepo: any;
  let mockProjectMemberRepo: any;
  let policyService: AuthorizationPolicyService;

  beforeEach(() => {
    mockUserRepo = {
      findOne: vi.fn().mockResolvedValue({
        id: 'user-1',
        status: UserAccountStatus.ACTIVE,
        tokenVersion: 1,
      }),
    };
    mockInstMembershipRepo = {
      findOne: vi.fn().mockResolvedValue(null),
    };
    mockProjectRepo = {
      findOne: vi.fn().mockResolvedValue({
        id: 'proj-1',
        ownerId: 'owner-1',
      }),
    };
    mockProjectMemberRepo = {
      findOne: vi.fn().mockResolvedValue(null),
    };

    policyService = new AuthorizationPolicyService(
      mockUserRepo,
      mockInstMembershipRepo,
      mockProjectRepo,
      mockProjectMemberRepo,
    );
  });

  it('rejects suspended/deactivated users and stale tokenVersion JWTs cleanly', async () => {
    mockUserRepo.findOne.mockResolvedValueOnce({
      id: 'user-1',
      status: UserAccountStatus.SUSPENDED,
      tokenVersion: 1,
    });
    await expect(policyService.verifyActiveSessionState('user-1', 1)).rejects.toThrow(
      UnauthorizedException,
    );

    mockUserRepo.findOne.mockResolvedValueOnce({
      id: 'user-1',
      status: UserAccountStatus.ACTIVE,
      tokenVersion: 2,
    });
    await expect(policyService.verifyActiveSessionState('user-1', 1)).rejects.toThrow(
      UnauthorizedException,
    );

    mockUserRepo.findOne.mockResolvedValueOnce(null);
    await expect(policyService.verifyActiveSessionState('deleted-user', 1)).rejects.toThrow(
      UnauthorizedException,
    );

    mockUserRepo.findOne.mockResolvedValueOnce({
      id: 'user-1',
      status: UserAccountStatus.ACTIVE,
      tokenVersion: 2,
      role: UserRole.RD_DIRECTOR,
      organizationId: 'org-1',
      departmentId: 'dept-1',
    });
    await expect(policyService.verifyAndHydrateSessionState('user-1', 2)).resolves.toEqual({
      role: UserRole.RD_DIRECTOR,
      organizationId: 'org-1',
      departmentId: 'dept-1',
    });
  });

  it('resolves contextual multi-institution memberships while blocking unauthorized global roles', async () => {
    const researcher = { id: 'user-1', role: UserRole.RESEARCHER, organizationId: 'org-a' };

    expect(
      await policyService.hasPermission(researcher, Permission.INSTITUTION_APPROVE_EXPENSE, 'org-b'),
    ).toBe(false);

    mockInstMembershipRepo.findOne.mockResolvedValueOnce({
      userId: 'user-1',
      organizationId: 'org-b',
      role: UserRole.FINANCE_OFFICER,
      status: InstitutionMembershipStatus.ACTIVE,
    });

    expect(
      await policyService.hasPermission(researcher, Permission.INSTITUTION_APPROVE_EXPENSE, 'org-b'),
    ).toBe(true);
  });

  it('enforces ACCEPTED and non-expired status for workspace access and blocks REVOKED/INVITED/EXPIRED', async () => {
    const outsider = { id: 'user-2', role: UserRole.RESEARCHER };
    mockProjectMemberRepo.findOne.mockResolvedValueOnce(null);
    await expect(policyService.assertWorkspaceAccess(outsider, 'proj-1')).rejects.toThrow(
      ForbiddenException,
    );

    mockProjectMemberRepo.findOne.mockResolvedValueOnce({
      projectId: 'proj-1',
      userId: 'user-2',
      status: ProjectMemberStatus.REVOKED,
    });
    await expect(policyService.assertWorkspaceAccess(outsider, 'proj-1')).rejects.toThrow(
      ForbiddenException,
    );

    mockProjectMemberRepo.findOne.mockResolvedValueOnce({
      projectId: 'proj-1',
      userId: 'user-2',
      status: ProjectMemberStatus.ACCEPTED,
      expiresAt: new Date(Date.now() - 60_000),
    });
    await expect(policyService.assertWorkspaceAccess(outsider, 'proj-1')).rejects.toThrow(
      ForbiddenException,
    );

    mockProjectMemberRepo.findOne.mockResolvedValueOnce({
      projectId: 'proj-1',
      userId: 'user-2',
      status: ProjectMemberStatus.ACCEPTED,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await expect(policyService.assertWorkspaceAccess(outsider, 'proj-1')).resolves.toBeUndefined();
  });

  it('PolicyGuard enforces @RequirePermission declaratively across controller endpoints', async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue([Permission.INSTITUTION_MANAGE_DEPARTMENTS]),
    } as unknown as Reflector;
    const guard = new PolicyGuard(reflector, policyService);

    const ctxForResearcher: any = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          user: { id: 'u1', role: UserRole.RESEARCHER, organizationId: 'org-1' },
          params: {},
          body: {},
          query: {},
        }),
      }),
    };

    await expect(guard.canActivate(ctxForResearcher)).rejects.toThrow(ForbiddenException);

    const ctxForDirector: any = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          user: { id: 'u2', role: UserRole.RD_DIRECTOR, organizationId: 'org-1' },
          params: {},
          body: {},
          query: {},
        }),
      }),
    };

    await expect(guard.canActivate(ctxForDirector)).resolves.toBe(true);
  });
});
