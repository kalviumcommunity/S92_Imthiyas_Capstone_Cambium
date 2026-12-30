import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { createHash } from 'crypto';
import {
  ALLOWED_INVITE_ROLES,
  AuthorizationPolicyService,
  Permission,
  assertCanInviteRole,
} from './authorization-policy.service';
import { SettingsSecurityController } from './settings-security.controller';
import { AuthService } from './auth.service';
import { AuditService } from '../audit/audit.service';
import { AuditController } from '../audit/audit.controller';
import { InstitutionService } from '../institution/institution.service';
import { FundingService } from '../institution/funding.service';
import { ExecutionComplianceService } from '../institution/execution-compliance.service';
import { UserRole } from '../users/entities/user.entity';
import { InstitutionMembershipStatus } from '../institution/entities/institution-membership.entity';
import { ROLES_KEY } from './decorators/roles.decorator';

const ORG_A = '11111111-1111-4111-8111-aaaaaaaaaaaa';
const ORG_B = '22222222-2222-4222-8222-bbbbbbbbbbbb';
const DEPT_A = '33333333-3333-4333-8333-aaaaaaaaaaaa';
const DEPT_B = '44444444-4444-4444-8444-bbbbbbbbbbbb';

const leaderOrgA = {
  id: 'u-leader-a',
  role: UserRole.UNIVERSITY_LEADERSHIP,
  organizationId: ORG_A,
  departmentId: null,
} as any;

const directorOrgA = {
  id: 'u-dir-a',
  role: UserRole.RD_DIRECTOR,
  organizationId: ORG_A,
  departmentId: null,
} as any;

const complianceOrgA = {
  id: 'u-comp-a',
  role: UserRole.COMPLIANCE_OFFICER,
  organizationId: ORG_A,
  departmentId: null,
} as any;

const deptHeadOrgA = {
  id: 'u-head-a',
  role: UserRole.DEPARTMENT_HEAD,
  organizationId: ORG_A,
  departmentId: DEPT_A,
} as any;

const directorNoOrg = {
  id: 'u-dir-noorg',
  role: UserRole.RD_DIRECTOR,
  organizationId: null,
  departmentId: null,
} as any;

const superAdmin = {
  id: 'u-super',
  role: UserRole.SUPER_ADMIN,
  organizationId: null,
  departmentId: null,
} as any;

describe('P0 Security Slice 1 — Identity, Effective Roles & Fail-Closed Multi-Tenancy', () => {
  describe('RSK-01: Invitation privilege ceiling & membership creation', () => {
    it('blocks DepartmentHead from inviting SuperAdmin or leadership/peer roles', () => {
      for (const forbidden of [
        UserRole.SUPER_ADMIN,
        UserRole.UNIVERSITY_LEADERSHIP,
        UserRole.RD_DIRECTOR,
        UserRole.FINANCE_OFFICER,
        UserRole.COMPLIANCE_OFFICER,
        UserRole.DEPARTMENT_HEAD,
      ]) {
        expect(() => assertCanInviteRole(UserRole.DEPARTMENT_HEAD, forbidden)).toThrow(
          ForbiddenException,
        );
      }

      for (const allowed of [
        UserRole.PI,
        UserRole.RESEARCHER,
        UserRole.FELLOW,
        UserRole.EXTERNAL_REVIEWER,
      ]) {
        expect(() => assertCanInviteRole(UserRole.DEPARTMENT_HEAD, allowed)).not.toThrow();
      }
    });

    it('blocks UniversityLeadership from minting peer UniversityLeadership or SuperAdmin', () => {
      expect(() =>
        assertCanInviteRole(UserRole.UNIVERSITY_LEADERSHIP, UserRole.SUPER_ADMIN),
      ).toThrow(ForbiddenException);
      expect(() =>
        assertCanInviteRole(UserRole.UNIVERSITY_LEADERSHIP, UserRole.UNIVERSITY_LEADERSHIP),
      ).toThrow(ForbiddenException);
      expect(() =>
        assertCanInviteRole(UserRole.UNIVERSITY_LEADERSHIP, UserRole.RD_DIRECTOR),
      ).not.toThrow();
      expect(() =>
        assertCanInviteRole(UserRole.SUPER_ADMIN, UserRole.SUPER_ADMIN),
      ).toThrow(ForbiddenException);
      expect(ALLOWED_INVITE_ROLES.has(UserRole.SUPER_ADMIN)).toBe(false);
    });

    it('enforces ceiling and non-null organizationId in SettingsSecurityController.createInvite', async () => {
      const ds = { query: vi.fn().mockResolvedValue([{ id: 'inv-1', status: 'PENDING' }]) } as any;
      const ctrl = new SettingsSecurityController(ds);

      await expect(
        ctrl.createInvite({ email: 'attacker@evil.edu', role: UserRole.UNIVERSITY_LEADERSHIP }, deptHeadOrgA),
      ).rejects.toThrow(ForbiddenException);
      expect(ds.query).not.toHaveBeenCalled();

      await expect(
        ctrl.createInvite({ email: 'pi@org.edu', role: UserRole.PI }, directorNoOrg),
      ).rejects.toThrow(ForbiddenException);
      expect(ds.query).not.toHaveBeenCalled();

      const ok = await ctrl.createInvite(
        { email: 'pi@org-a.edu', role: UserRole.PI },
        deptHeadOrgA,
      );
      expect(ok.success).toBe(true);
      expect(ds.query.mock.calls[0][1][0]).toBe(ORG_A);
    });

    it('scopes listInvites by organizationId for non-SuperAdmin and fails closed without orgId', async () => {
      const ds = { query: vi.fn().mockResolvedValue([]) } as any;
      const ctrl = new SettingsSecurityController(ds);

      const empty = await ctrl.listInvites(directorNoOrg);
      expect(empty).toEqual({ success: true, count: 0, data: [] });
      expect(ds.query).not.toHaveBeenCalled();

      await ctrl.listInvites(deptHeadOrgA);
      expect(ds.query.mock.calls[0][0]).toContain('organization_id = $2');
      expect(ds.query.mock.calls[0][1]).toEqual([deptHeadOrgA.id, ORG_A]);
    });

    it('rejects null-org or SuperAdmin invite tokens on register() and upserts ACTIVE institution_memberships on valid redeem', async () => {
      const executedQueries: Array<{ sql: string; params?: any[] }> = [];
      const userRepo: any = {
        createQueryBuilder: vi.fn(() => ({
          where: vi.fn().mockReturnThis(),
          orWhere: vi.fn().mockReturnThis(),
          getOne: vi.fn().mockResolvedValue(null),
        })),
        save: vi.fn(async (u: any) => ({ id: 'new-user-1', ...u })),
        create: vi.fn((d: any) => d),
      };
      const fakeManager = {
        query: vi.fn(async (sql: string, params?: any[]) => {
          executedQueries.push({ sql, params });
          if (sql.includes('UPDATE public.organization_invites')) {
            return [{ id: 'inv-ok', organization_id: ORG_A, role: UserRole.PI }];
          }
          return [];
        }),
        save: vi.fn(async (_cls: any, entity: any) => ({ id: 'new-user-1', ...entity })),
        create: vi.fn((_cls: any, data: any) => data),
      };
      const dataSource: any = {
        isInitialized: true,
        query: vi.fn(),
        transaction: vi.fn(async (cb: any) => cb(fakeManager)),
      };

      const authService = new AuthService(
        userRepo,
        { find: vi.fn().mockResolvedValue([]) } as any,
        { sign: vi.fn().mockReturnValue('tok') } as any,
        undefined,
        undefined,
        dataSource,
      );

      // 1. Null-org invite rejected
      dataSource.query.mockResolvedValueOnce([
        { id: 'inv-null', organization_id: null, role: UserRole.PI, email: 'a@org-a.edu' },
      ]);
      await expect(
        authService.register({
          username: 'newa',
          email: 'a@org-a.edu',
          password: 'Password123!',
          inviteToken: 'raw-null-token',
        } as any),
      ).rejects.toThrow(BadRequestException);

      // 2. SuperAdmin invite rejected instead of silently accepted
      dataSource.query.mockResolvedValueOnce([
        { id: 'inv-sa', organization_id: ORG_A, role: UserRole.SUPER_ADMIN, email: 'a@org-a.edu' },
      ]);
      await expect(
        authService.register({
          username: 'newa',
          email: 'a@org-a.edu',
          password: 'Password123!',
          inviteToken: 'raw-sa-token',
        } as any),
      ).rejects.toThrow(BadRequestException);

      // 3. Valid invite redeems atomically AND inserts ACTIVE institution_memberships row
      const rawToken = 'valid-org-a-token';
      dataSource.query.mockResolvedValueOnce([
        { id: 'inv-ok', organization_id: ORG_A, role: UserRole.PI, email: 'pi@org-a.edu' },
      ]);
      const result = await authService.register({
        username: 'newpi',
        email: 'pi@org-a.edu',
        password: 'Password123!',
        inviteToken: rawToken,
      } as any);
      expect(result).toBeDefined();

      const membershipInsert = executedQueries.find((q) =>
        q.sql.includes('INSERT INTO public.institution_memberships'),
      );
      expect(membershipInsert).toBeDefined();
      expect(membershipInsert!.params).toEqual(['new-user-1', ORG_A, UserRole.PI]);
      expect(dataSource.query.mock.calls[2][1][0]).toBe(
        createHash('sha256').update(rawToken).digest('hex'),
      );
    });
  });

  describe('RSK-02: AuditService fail-closed multi-tenant scoping & SuperAdmin-only /verify', () => {
    it('restricts GET /audit/verify metadata and service execution strictly to SuperAdmin', async () => {
      const roles = Reflect.getMetadata(ROLES_KEY, AuditController.prototype.verifyLedgerIntegrity);
      expect(roles).toEqual([UserRole.SUPER_ADMIN]);

      const service = new AuditService({ isInitialized: false } as any);
      await expect(service.verifyLedgerIntegrity(leaderOrgA)).rejects.toThrow(ForbiddenException);
      await expect(service.verifyLedgerIntegrity(complianceOrgA)).rejects.toThrow(ForbiddenException);
      await expect(service.verifyLedgerIntegrity(directorOrgA)).rejects.toThrow(ForbiddenException);
      await expect(service.verifyLedgerIntegrity(superAdmin)).resolves.toMatchObject({
        status: 'VERIFICATION_ERROR',
        completed: false,
        failureCategory: 'DATABASE_ERROR',
      });
    });

    it('prefers immutable audit.organization_id snapshot with legacy users.organization_id fallback and fails closed without orgId', async () => {
      const leftJoin = vi.fn().mockReturnThis();
      const andWhere = vi.fn().mockReturnThis();
      const qb: any = {
        leftJoin,
        andWhere,
        orderBy: vi.fn().mockReturnThis(),
        addOrderBy: vi.fn().mockReturnThis(),
        skip: vi.fn().mockReturnThis(),
        take: vi.fn().mockReturnThis(),
        getManyAndCount: vi.fn().mockResolvedValue([[], 0]),
      };
      const ds = {
        isInitialized: true,
        getRepository: vi.fn(() => ({ createQueryBuilder: vi.fn(() => qb) })),
      } as any;

      const service = new AuditService(ds);

      const noOrg = await service.getAuditLogs({ limit: 10 }, directorNoOrg);
      expect(noOrg).toEqual({ logs: [], total: 0 });
      expect(ds.getRepository).not.toHaveBeenCalled();

      await service.getAuditLogs({ limit: 10 }, complianceOrgA);
      expect(leftJoin).toHaveBeenCalledWith('users', 'u', 'u.id = audit.user_id');
      expect(andWhere).toHaveBeenCalledWith(
        '(audit.organization_id = :actorOrgId OR (audit.organization_id IS NULL AND u.organization_id = :actorOrgId))',
        { actorOrgId: ORG_A },
      );

      await expect(service.exportSignedProof(directorNoOrg)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('RSK-03: Institution, Funding & ExecutionCompliance fail-closed scoping', () => {
    it('fails closed on getCommandCentreOverview without orgId and scopes milestones/projects by orgId', async () => {
      const makeQb = () => ({
        innerJoin: vi.fn().mockReturnThis(),
        getMany: vi.fn().mockResolvedValue([]),
      });
      const milestoneQb = makeQb();
      const projectQb = makeQb();

      const service = new InstitutionService(
        {} as any,
        { find: vi.fn().mockResolvedValue([]) } as any,
        { find: vi.fn().mockResolvedValue([]) } as any,
        { find: vi.fn().mockResolvedValue([]) } as any,
        { find: vi.fn().mockResolvedValue([]), createQueryBuilder: vi.fn(() => milestoneQb) } as any,
        { find: vi.fn().mockResolvedValue([]) } as any,
        { find: vi.fn().mockResolvedValue([]), createQueryBuilder: vi.fn(() => projectQb) } as any,
        { count: vi.fn().mockResolvedValue(4) } as any,
      );

      await expect(service.getCommandCentreOverview(directorNoOrg)).rejects.toThrow(
        ForbiddenException,
      );

      await service.getCommandCentreOverview(leaderOrgA);
      expect(milestoneQb.innerJoin).toHaveBeenCalledWith(
        'departments',
        'd',
        'd.id = m.department_id AND d.organization_id = :orgId',
        { orgId: ORG_A },
      );
      expect(projectQb.innerJoin).toHaveBeenCalledWith(
        'users',
        'u',
        'u.id = p.owner_id AND u.organization_id = :orgId',
        { orgId: ORG_A },
      );
    });

    it('drops OR IS NULL leaks and fails closed in FundingService.listExpenses and ExecutionComplianceService', async () => {
      const expClauses: string[] = [];
      const expQb: any = {
        innerJoin: vi.fn().mockReturnThis(),
        andWhere: vi.fn((c: string) => {
          expClauses.push(c);
          return expQb;
        }),
        orderBy: vi.fn().mockReturnThis(),
        getMany: vi.fn().mockResolvedValue([]),
      };
      const funding = new FundingService(
        {} as any,
        {} as any,
        { createQueryBuilder: vi.fn(() => expQb) } as any,
      );

      expect(await funding.listExpenses(directorNoOrg)).toEqual({
        success: true,
        count: 0,
        data: [],
      });

      await funding.listExpenses(leaderOrgA);
      expect(expQb.innerJoin).toHaveBeenCalled();
      expect(expClauses.join(' ')).toContain('fa.organization_id = :orgId');
      expect(expClauses.join(' ')).not.toContain('IS NULL');

      const cpClauses: string[] = [];
      const cpQb: any = {
        andWhere: vi.fn((c: string) => {
          cpClauses.push(c);
          return cpQb;
        }),
        orderBy: vi.fn().mockReturnThis(),
        getMany: vi.fn().mockResolvedValue([]),
      };
      const ec = new ExecutionComplianceService(
        {} as any,
        {} as any,
        { createQueryBuilder: vi.fn(() => cpQb) } as any,
      );

      expect(await ec.listComplianceProtocols(directorNoOrg)).toEqual({
        success: true,
        count: 0,
        data: [],
      });
      await ec.listComplianceProtocols(complianceOrgA);
      expect(cpClauses.join(' ')).toContain('cp.organization_id = :orgId');
      expect(cpClauses.join(' ')).not.toContain('IS NULL');
    });

    it('passes resolved organizationId in completeMilestone to block Org B and allow Org A', async () => {
      const milestoneOrgB = {
        id: 'm-b',
        projectId: 'p-b',
        departmentId: DEPT_B,
        ownerId: 'u-b',
        department: { id: DEPT_B, organizationId: ORG_B },
        status: 'PLANNED',
      };
      const milestoneOrgA = {
        id: 'm-a',
        projectId: 'p-a',
        departmentId: DEPT_A,
        ownerId: 'u-a',
        department: { id: DEPT_A, organizationId: ORG_A },
        status: 'PLANNED',
      };
      const milestoneRepo: any = {
        findOne: vi.fn(async ({ where }: any) =>
          where.id === 'm-b' ? milestoneOrgB : milestoneOrgA,
        ),
        save: vi.fn(async (m: any) => m),
      };
      const ec = new ExecutionComplianceService(milestoneRepo, {} as any, {} as any);

      await expect(ec.completeMilestone('m-b', leaderOrgA)).rejects.toThrow(ForbiddenException);
      const completed = await ec.completeMilestone('m-a', leaderOrgA);
      expect(completed.data.status).toBe('COMPLETED');
    });
  });

  describe('RSK-07: Effective role resolution isolation across institutions', () => {
    let instRepo: any;
    let policy: AuthorizationPolicyService;

    beforeEach(() => {
      instRepo = { findOne: vi.fn().mockResolvedValue(null) };
      policy = new AuthorizationPolicyService(undefined, instRepo, undefined, undefined);
    });

    it('does not leak Org A UniversityLeadership role into Org B', async () => {
      expect(
        await policy.hasPermission(leaderOrgA, Permission.INSTITUTION_MANAGE_FUNDING, ORG_A),
      ).toBe(true);
      expect(
        await policy.hasPermission(leaderOrgA, Permission.INSTITUTION_MANAGE_FUNDING, ORG_B),
      ).toBe(false);
    });

    it('resolves exact ACTIVE membership role per org and ignores SUSPENDED/REVOKED memberships', async () => {
      const multiOrgUser = {
        id: 'u-multi',
        role: UserRole.RESEARCHER,
        organizationId: ORG_A,
      } as any;

      instRepo.findOne.mockResolvedValueOnce({
        userId: 'u-multi',
        organizationId: ORG_B,
        role: UserRole.RD_DIRECTOR,
        status: InstitutionMembershipStatus.ACTIVE,
      });
      expect(
        await policy.hasPermission(multiOrgUser, Permission.INSTITUTION_MANAGE_FUNDING, ORG_B),
      ).toBe(true);
      expect(
        await policy.hasPermission(multiOrgUser, Permission.INSTITUTION_MANAGE_FUNDING, ORG_A),
      ).toBe(false);

      // Suspended membership returns null from status: ACTIVE query -> denied
      instRepo.findOne.mockResolvedValueOnce(null);
      expect(
        await policy.hasPermission(multiOrgUser, Permission.INSTITUTION_MANAGE_FUNDING, ORG_B),
      ).toBe(false);

      // Explicit check that non-ACTIVE membership returned by broken mock still grants zero roles
      instRepo.findOne.mockResolvedValueOnce({
        userId: 'u-multi',
        organizationId: ORG_B,
        role: UserRole.RD_DIRECTOR,
        status: InstitutionMembershipStatus.REVOKED,
      });
      const roles = await policy.resolveEffectiveRoles(multiOrgUser, ORG_B);
      expect(roles).toEqual([]);
    });

    it('keeps SuperAdmin explicitly global across institutions', async () => {
      expect(
        await policy.hasPermission(superAdmin, Permission.INSTITUTION_MANAGE_FUNDING, ORG_B),
      ).toBe(true);
    });

    it('suppresses primaryRole when the user primary-org membership row is SUSPENDED or REVOKED (B1)', async () => {
      instRepo.findOne.mockResolvedValue({
        userId: leaderOrgA.id,
        organizationId: ORG_A,
        role: UserRole.UNIVERSITY_LEADERSHIP,
        status: InstitutionMembershipStatus.SUSPENDED,
      });
      const roles = await policy.resolveEffectiveRoles(leaderOrgA, ORG_A);
      expect(roles).toEqual([]);
      expect(
        await policy.hasPermission(leaderOrgA, Permission.INSTITUTION_MANAGE_FUNDING, ORG_A),
      ).toBe(false);
    });

    it('allows independent null-org owner to complete their own milestone while blocking foreign officers (B4/B5)', async () => {
      const personalMilestone = {
        id: 'm-personal',
        projectId: 'p-personal',
        departmentId: null,
        ownerId: 'u-solo',
        department: null,
        status: 'PLANNED',
      };
      const ec = new ExecutionComplianceService(
        {
          findOne: vi.fn().mockResolvedValue(personalMilestone),
          save: vi.fn(async (m: any) => m),
        } as any,
        {} as any,
        {} as any,
      );

      // Foreign org leader cannot complete null-dept milestone without workspace ownership
      await expect(ec.completeMilestone('m-personal', leaderOrgA)).rejects.toThrow(
        ForbiddenException,
      );

      // Independent owner can complete their own milestone
      const res = await ec.completeMilestone('m-personal', {
        id: 'u-solo',
        role: UserRole.RESEARCHER,
        organizationId: null,
      } as any);
      expect(res.data.status).toBe('COMPLETED');
    });
  });

  describe('B2, B3 & B6: PolicyGuard query spoofing, missing policyService fail-closed, inviter re-check', () => {
    it('ignores untrusted ?organizationId= query param in PolicyGuard (B2)', async () => {
      const { PolicyGuard } = await import('./guards/policy.guard');
      const instRepo = {
        findOne: vi.fn(async ({ where }: any) =>
          where?.organizationId === ORG_A
            ? {
                userId: 'u-multi',
                organizationId: ORG_A,
                role: UserRole.UNIVERSITY_LEADERSHIP,
                status: InstitutionMembershipStatus.ACTIVE,
              }
            : null,
        ),
      } as any;
      const policy = new AuthorizationPolicyService(undefined, instRepo, undefined, undefined);
      const reflector = {
        getAllAndOverride: vi.fn().mockReturnValue([Permission.INSTITUTION_MANAGE_FUNDING]),
      } as any;
      const guard = new PolicyGuard(reflector, policy);

      // Caller is Researcher in ORG_B but tries to spoof ?organizationId=ORG_A
      const ctx: any = {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({
            user: { id: 'u-multi', role: UserRole.RESEARCHER, organizationId: ORG_B },
            params: {},
            body: {},
            query: { organizationId: ORG_A },
          }),
        }),
      };

      await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    });

    it('fails closed on listMilestones and listRisks when projectId is supplied without policyService (B3)', async () => {
      const ec = new ExecutionComplianceService(
        { createQueryBuilder: vi.fn() } as any,
        { createQueryBuilder: vi.fn() } as any,
        {} as any,
      );

      await expect(ec.listMilestones('proj-other', deptHeadOrgA)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(ec.listRisks('proj-other', deptHeadOrgA)).rejects.toThrow(
        ForbiddenException,
      );
      expect(await ec.listMilestones('proj-other', directorNoOrg)).toEqual({
        success: true,
        count: 0,
        data: [],
      });
    });

    it('rejects pending invite redemption when inviter was demoted or offboarded (B6)', async () => {
      const userRepo: any = {
        createQueryBuilder: vi.fn(() => ({
          where: vi.fn().mockReturnThis(),
          orWhere: vi.fn().mockReturnThis(),
          getOne: vi.fn().mockResolvedValue(null),
        })),
      };
      const dataSource: any = {
        isInitialized: true,
        query: vi
          .fn()
          .mockResolvedValueOnce([
            {
              id: 'inv-demoted',
              organization_id: ORG_A,
              inviter_id: 'u-demoted',
              role: UserRole.DEPARTMENT_HEAD,
              email: 'target@org-a.edu',
            },
          ])
          .mockResolvedValueOnce([
            { role: UserRole.RESEARCHER, status: 'ACTIVE', organization_id: ORG_A },
          ]),
      };
      const authService = new AuthService(
        userRepo,
        { find: vi.fn().mockResolvedValue([]) } as any,
        { sign: vi.fn() } as any,
        undefined,
        undefined,
        dataSource,
      );

      await expect(
        authService.register({
          username: 'targetuser',
          email: 'target@org-a.edu',
          password: 'Password123!',
          inviteToken: 'stale-inviter-token',
        } as any),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
