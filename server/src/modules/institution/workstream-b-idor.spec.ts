import { describe, it, expect, vi, afterEach } from 'vitest';
import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { ExecutionComplianceService } from './execution-compliance.service';
import { FundingService } from './funding.service';
import { ProposalsService } from './proposals.service';
import { InstitutionService } from './institution.service';
import { AuthorizationPolicyService } from '../auth/authorization-policy.service';
import { ChatGateway } from '../chat/chat.gateway';
import { UserRole } from '../users/entities/user.entity';

describe('Workstream B — Cross-Tenant IDOR, Fail-Closed Policy & WS ACL Hardening', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('blocks ?projectId= milestone & risk IDOR for non-members via AuthorizationPolicyService', async () => {
    const mockPolicy: any = {
      assertWorkspaceAccess: vi.fn().mockRejectedValue(new ForbiddenException('Not a workspace member')),
    };
    const milestoneRepo: any = {
      createQueryBuilder: vi.fn(),
      save: vi.fn(),
      create: vi.fn((v) => v),
    };
    const service = new ExecutionComplianceService(
      milestoneRepo,
      {} as any,
      {} as any,
      undefined,
      undefined,
      mockPolicy,
    );

    const outsider = { id: 'u-outsider', role: UserRole.RESEARCHER, organizationId: 'org-a' };
    await expect(
      service.listMilestones('22222222-2222-4222-8222-222222222222', outsider),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.createMilestone(outsider, { projectId: '22222222-2222-4222-8222-222222222222', title: 'Injected' } as any),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.createRisk(outsider, { projectId: '22222222-2222-4222-8222-222222222222', title: 'Injected Risk' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks cross-org compliance protocol review and funding state/expense settlement', async () => {
    const protocolRepo: any = {
      findOne: vi.fn().mockResolvedValue({
        id: 'prot-1',
        organizationId: 'org-b',
        departmentId: 'dept-b',
        piUserId: 'pi-b',
      }),
    };
    const complianceSvc = new ExecutionComplianceService({} as any, {} as any, protocolRepo);
    await expect(
      complianceSvc.reviewComplianceProtocol(
        'prot-1',
        { id: 'comp-a', role: UserRole.COMPLIANCE_OFFICER, organizationId: 'org-a' },
        { status: 'APPROVED' } as any,
      ),
    ).rejects.toThrow(ForbiddenException);

    const accountRepo: any = {
      findOne: vi.fn().mockResolvedValue({
        id: 'acc-b',
        organizationId: 'org-b',
        departmentId: 'dept-b',
        piUserId: 'pi-b',
      }),
    };
    const expenseRepo: any = {
      findOne: vi.fn().mockResolvedValue({
        id: 'exp-b',
        fundingAccountId: 'acc-b',
        amount: '100',
        status: 'PENDING',
      }),
    };
    const fundingSvc = new FundingService(accountRepo, {} as any, expenseRepo);
    const financeOrgA = { id: 'fin-a', role: UserRole.FINANCE_OFFICER, organizationId: 'org-a' };

    await expect(fundingSvc.updateFinancialState('acc-b', financeOrgA, 'CLOSED')).rejects.toThrow(ForbiddenException);
    await expect(fundingSvc.settleExpense('exp-b', financeOrgA, true)).rejects.toThrow(ForbiddenException);
  });

  it('blocks self-review on ProposalsService and restricts EXTERNAL_REVIEWER to active assignments', async () => {
    const qb: any = {
      orderBy: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([]),
    };
    const proposalRepo: any = {
      createQueryBuilder: vi.fn().mockReturnValue(qb),
      findOne: vi.fn().mockResolvedValue({
        id: 'prop-1',
        leadUserId: 'pi-1',
        organizationId: 'org-a',
        status: 'DRAFTING',
      }),
    };
    const mockDs: any = { query: vi.fn().mockResolvedValue([]) };
    const proposalsSvc = new ProposalsService(proposalRepo, {} as any, {} as any, undefined, mockDs);

    await proposalsSvc.listProposals({ id: 'ext-1', role: UserRole.EXTERNAL_REVIEWER, organizationId: 'org-a' });
    expect(qb.innerJoin).toHaveBeenCalledWith(
      'proposal_reviewer_assignments',
      'pra',
      expect.stringContaining('pra.reviewer_id = :uid'),
      { uid: 'ext-1' },
    );

    // Fail closed when dataSource is absent for EXTERNAL_REVIEWER
    const noDsSvc = new ProposalsService(proposalRepo, {} as any, {} as any);
    const emptyRes = await noDsSvc.listProposals({ id: 'ext-1', role: UserRole.EXTERNAL_REVIEWER, organizationId: 'org-a' });
    expect(emptyRes).toEqual({ success: true, count: 0, data: [] });

    await expect(
      proposalsSvc.recordReviewDecision(
        'prop-1',
        { id: 'pi-1', role: UserRole.PI, organizationId: 'org-a' },
        { stage: 'SUPERVISOR', decision: 'APPROVED' } as any,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks cross-org department creation by non-SuperAdmin in InstitutionService', async () => {
    const instSvc = new InstitutionService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    await expect(
      instSvc.createDepartment(
        { id: 'dir-a', role: UserRole.RD_DIRECTOR, organizationId: 'org-a' },
        { organizationId: 'org-b', name: 'Hijacked Dept', code: 'HIJ' } as any,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('fails closed in AuthorizationPolicyService.verifyActiveSessionState on production DB error', async () => {
    process.env.NODE_ENV = 'production';
    const policySvc = new AuthorizationPolicyService({
      findOne: vi.fn().mockRejectedValue(new Error('DB connection lost')),
    } as any);
    await expect(policySvc.verifyActiveSessionState('user-1', 1)).rejects.toThrow(ServiceUnavailableException);
  });

  it('blocks expired workspace memberships and arbitrary non-allowlisted room names in ChatGateway', async () => {
    const projectUuid = '33333333-3333-4333-8333-333333333333';
    const gateway = new ChatGateway(
      undefined,
      { findOne: vi.fn().mockResolvedValue({ id: projectUuid, ownerId: 'owner-1', visibility: 'PRIVATE' }) } as any,
      {
        findOne: vi.fn().mockResolvedValue({
          projectId: projectUuid,
          userId: 'user-b',
          status: 'ACCEPTED',
          expiresAt: new Date(Date.now() - 10_000),
        }),
      } as any,
    );

    expect(await (gateway as any).authorizeRoomAccess(`workspace:${projectUuid}`, 'user-b')).toBe(false);
    expect(await (gateway as any).authorizeRoomAccess('secret_lab_channel', 'user-b')).toBe(false);
    expect(await (gateway as any).authorizeRoomAccess('general', 'user-b')).toBe(true);
  });
});
