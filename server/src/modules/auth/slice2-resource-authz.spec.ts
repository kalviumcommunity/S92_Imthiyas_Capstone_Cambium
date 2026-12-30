import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { ROLES_KEY } from './decorators/roles.decorator';
import { UserRole } from '../users/entities/user.entity';
import type { AuthenticatedUser } from './guards/jwt-auth.guard';
import { ProposalsService } from '../institution/proposals.service';
import {
  PeerReviewController,
  AssignReviewerDto,
} from '../peer-review/peer-review.controller';
import { OpportunitiesService } from '../opportunities/opportunities.service';
import { ProjectsService } from '../projects/projects.service';
import { UpdateProjectDto } from '../projects/dto/update-project.dto';
import { FundingService } from '../institution/funding.service';
import { ExecutionComplianceService } from '../institution/execution-compliance.service';
import { CRediTRole } from '../projects/entities/project-member.entity';

const ORG_A = 'aaaa0000-0000-4000-8000-000000000001';
const ORG_B = 'bbbb0000-0000-4000-8000-000000000002';
const DEPT_A = 'dddd0000-0000-4000-8000-000000000001';
const DEPT_B = 'dddd0000-0000-4000-8000-000000000002';
const PROJ_A = 'eeee0000-0000-4000-8000-000000000001';
const PROJ_B = 'eeee0000-0000-4000-8000-000000000002';
const PROP_A = 'ffff0000-0000-4000-8000-000000000001';
const PROP_B = 'ffff0000-0000-4000-8000-000000000002';

const USER_LEAD_A: AuthenticatedUser = {
  id: '10000000-0000-4000-8000-000000000001',
  email: 'lead@orga.edu',
  role: UserRole.PI,
  organizationId: ORG_A,
  departmentId: DEPT_A,
};
const USER_MEMBER_A: AuthenticatedUser = {
  id: '10000000-0000-4000-8000-000000000002',
  email: 'member@orga.edu',
  role: UserRole.RESEARCHER,
  organizationId: ORG_A,
  departmentId: DEPT_A,
};
const USER_RD_A: AuthenticatedUser = {
  id: '10000000-0000-4000-8000-000000000003',
  email: 'rd@orga.edu',
  role: UserRole.RD_DIRECTOR,
  organizationId: ORG_A,
};
const USER_RD_B: AuthenticatedUser = {
  id: '20000000-0000-4000-8000-000000000001',
  email: 'rd@orgb.edu',
  role: UserRole.RD_DIRECTOR,
  organizationId: ORG_B,
};
const USER_EXT_REV: AuthenticatedUser = {
  id: '30000000-0000-4000-8000-000000000001',
  email: 'ext@review.org',
  role: UserRole.EXTERNAL_REVIEWER,
  organizationId: ORG_B,
};
const USER_SUPER: AuthenticatedUser = {
  id: '90000000-0000-4000-8000-000000000001',
  email: 'admin@cambium.org',
  role: UserRole.SUPER_ADMIN,
  organizationId: null,
};
const USER_NO_ORG_RD: AuthenticatedUser = {
  id: '40000000-0000-4000-8000-000000000001',
  email: 'nullorg-rd@cambium.org',
  role: UserRole.RD_DIRECTOR,
  organizationId: null,
};

describe('P0 Security Slice 2 — Resource-Level Authorization & Ownership', () => {
  describe('Target A: ProposalsService review & external reviewer authorization (RSK-06)', () => {
    const makeProposalService = (proposal: any, dsQuery: any, existingReview: any = null) => {
      const proposalRepo = {
        findOne: vi.fn().mockResolvedValue({ ...proposal }),
        save: vi.fn(async (p: any) => p),
        create: vi.fn((d: any) => d),
      };
      const revisionRepo = {
        find: vi.fn().mockResolvedValue([]),
        create: vi.fn((d: any) => d),
        save: vi.fn(async (r: any) => r),
      };
      const reviewRepo = {
        find: vi.fn().mockResolvedValue([]),
        findOne: vi.fn().mockResolvedValue(existingReview),
        create: vi.fn((d: any) => ({ id: 'rev-new', ...d })),
        save: vi.fn(async (r: any) => r),
      };
      const manager = {
        query: vi.fn(dsQuery),
        getRepository: vi.fn((entity: any) => {
          const name = entity?.name;
          if (name === 'Proposal') return proposalRepo;
          if (name === 'ProposalReview') return reviewRepo;
          return revisionRepo;
        }),
      };
      const dataSource = {
        query: vi.fn(dsQuery),
        transaction: vi.fn(async (cb: any) => cb(manager)),
      };
      return {
        service: new ProposalsService(
          proposalRepo as any,
          revisionRepo as any,
          reviewRepo as any,
          undefined,
          dataSource as any,
        ),
        dataSource,
        manager,
        proposalRepo,
        reviewRepo,
      };
    };

    it('denies unassigned ExternalReviewer on EXTERNAL_REVIEW proposal', async () => {
      const { service } = makeProposalService(
        { id: PROP_A, organizationId: ORG_A, departmentId: DEPT_A, leadUserId: USER_LEAD_A.id, status: 'EXTERNAL_REVIEW' },
        async () => [],
      );
      await expect(
        service.recordReviewDecision(PROP_A, USER_EXT_REV, {
          stage: 'EXTERNAL',
          decision: 'APPROVED',
          comments: 'Unauthorized approval',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('denies ExternalReviewer with expired assignment or wrong organization_id snapshot', async () => {
      const expired = makeProposalService(
        { id: PROP_A, organizationId: ORG_A, departmentId: DEPT_A, leadUserId: USER_LEAD_A.id, status: 'EXTERNAL_REVIEW' },
        async () => [{ id: 'pra-1', organization_id: ORG_A, status: 'ASSIGNED', expires_at: new Date(Date.now() - 60_000).toISOString() }],
      );
      await expect(
        expired.service.recordReviewDecision(PROP_A, USER_EXT_REV, {
          stage: 'EXTERNAL',
          decision: 'APPROVED',
          comments: 'Expired review',
        }),
      ).rejects.toThrow(ForbiddenException);

      const wrongOrg = makeProposalService(
        { id: PROP_A, organizationId: ORG_A, departmentId: DEPT_A, leadUserId: USER_LEAD_A.id, status: 'EXTERNAL_REVIEW' },
        async () => [{ id: 'pra-2', organization_id: ORG_B, status: 'ASSIGNED', expires_at: null }],
      );
      await expect(
        wrongOrg.service.recordReviewDecision(PROP_A, USER_EXT_REV, {
          stage: 'EXTERNAL',
          decision: 'APPROVED',
          comments: 'Cross-org mismatch',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects reviews on DRAFTING, terminal APPROVED/REJECTED, and duplicate stage submissions', async () => {
      const drafting = makeProposalService(
        { id: PROP_A, organizationId: ORG_A, departmentId: DEPT_A, leadUserId: USER_LEAD_A.id, status: 'DRAFTING' },
        async () => [],
      );
      await expect(
        drafting.service.recordReviewDecision(PROP_A, USER_EXT_REV, {
          stage: 'EXTERNAL',
          decision: 'REJECTED',
          comments: 'Should fail',
        }),
      ).rejects.toThrow(ForbiddenException);

      const terminal = makeProposalService(
        { id: PROP_A, organizationId: ORG_A, departmentId: DEPT_A, leadUserId: USER_LEAD_A.id, status: 'APPROVED' },
        async () => [],
      );
      await expect(
        terminal.service.recordReviewDecision(PROP_A, USER_RD_A, {
          stage: 'INTERNAL',
          decision: 'REJECTED',
          comments: 'Already approved',
        }),
      ).rejects.toThrow(ConflictException);

      const duplicate = makeProposalService(
        { id: PROP_A, organizationId: ORG_A, departmentId: DEPT_A, leadUserId: USER_LEAD_A.id, status: 'INTERNAL_REVIEW' },
        async () => [],
        { id: 'existing-rev' },
      );
      await expect(
        duplicate.service.recordReviewDecision(PROP_A, USER_RD_A, {
          stage: 'INTERNAL',
          decision: 'APPROVED',
          comments: 'Duplicate review',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('blocks lead self-review and allows assigned unexpired ExternalReviewer', async () => {
      const selfReview = makeProposalService(
        { id: PROP_A, organizationId: ORG_A, departmentId: DEPT_A, leadUserId: USER_RD_A.id, status: 'INTERNAL_REVIEW' },
        async () => [],
      );
      await expect(
        selfReview.service.recordReviewDecision(PROP_A, USER_RD_A, {
          stage: 'INTERNAL',
          decision: 'APPROVED',
          comments: 'Self approve',
        }),
      ).rejects.toThrow(ForbiddenException);

      const valid = makeProposalService(
        { id: PROP_A, organizationId: ORG_A, departmentId: DEPT_A, leadUserId: USER_LEAD_A.id, status: 'EXTERNAL_REVIEW' },
        async (sql: string) => {
          if (sql.includes('SELECT id, organization_id')) {
            return [{ id: 'pra-ok', organization_id: ORG_A, status: 'ASSIGNED', expires_at: new Date(Date.now() + 3_600_000).toISOString() }];
          }
          if (sql.includes('UPDATE public.proposal_reviewer_assignments')) {
            return [{ id: 'pra-ok' }];
          }
          return [];
        },
      );
      const res = await valid.service.recordReviewDecision(PROP_A, USER_EXT_REV, {
        stage: 'EXTERNAL',
        decision: 'APPROVED',
        rubricScore: 92,
        comments: 'Strong methodology.',
      });
      expect(res.success).toBe(true);
      expect(res.data.proposal.status).toBe('APPROVED');
      expect(valid.manager.query).toHaveBeenCalledWith(
        expect.stringContaining("SET status = 'SUBMITTED'"),
        ['pra-ok'],
      );
    });
  });

  describe('Target B: PeerReviewController tenant & editorial boundaries (RSK-06)', () => {
    it('removes bare PI from recordDecision @Roles metadata', () => {
      const roles = Reflect.getMetadata(ROLES_KEY, PeerReviewController.prototype.recordDecision) as string[];
      expect(roles).not.toContain(UserRole.PI);
      expect(roles).toContain(UserRole.RD_DIRECTOR);
      expect(roles).toContain(UserRole.SUPER_ADMIN);
    });

    it('requires authorId in AssignReviewerDto via class-validator', async () => {
      const dto = plainToInstance(AssignReviewerDto, {
        manuscriptRef: 'CAMBIUM-MS-100',
        title: 'Test Paper',
        reviewerId: USER_EXT_REV.id,
      });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'authorId')).toBe(true);
    });

    it('scopes getCreditMatrix to caller organizationId for editorial roles and fails closed when null', async () => {
      const query = vi.fn().mockResolvedValue([]);
      const controller = new PeerReviewController({ query } as any);

      const nullOrgRes = await controller.getCreditMatrix('CAMBIUM-MS-100', USER_NO_ORG_RD);
      expect(nullOrgRes.data).toBeNull();
      expect(query).not.toHaveBeenCalled();

      await controller.getCreditMatrix('CAMBIUM-MS-100', USER_RD_B);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('organization_id IS NOT NULL'),
        ['CAMBIUM-MS-100', ORG_B],
      );
    });

    it('rejects cross-org editorial recordDecision, author-org mismatch on assignReviewer, and expired evaluation', async () => {
      const query = vi.fn();
      const controller = new PeerReviewController({ query } as any);

      // Cross-org author in assignReviewer
      query.mockResolvedValueOnce([
        { id: USER_LEAD_A.id, organization_id: ORG_A },
        { id: USER_EXT_REV.id, organization_id: ORG_B },
      ]);
      await expect(
        controller.assignReviewer(
          {
            manuscriptRef: 'CAMBIUM-MS-100',
            title: 'Cross Org',
            authorId: USER_LEAD_A.id,
            reviewerId: USER_EXT_REV.id,
          },
          USER_RD_B,
        ),
      ).rejects.toThrow(ForbiddenException);

      // Valid same-org author with external reviewer succeeds
      query
        .mockResolvedValueOnce([
          { id: USER_LEAD_A.id, organization_id: ORG_A },
          { id: USER_EXT_REV.id, organization_id: ORG_B },
        ])
        .mockResolvedValueOnce([{ id: 'assign-ok', status: 'ASSIGNED' }]);
      const assigned = await controller.assignReviewer(
        {
          manuscriptRef: 'CAMBIUM-MS-100',
          title: 'Same Org Author',
          authorId: USER_LEAD_A.id,
          reviewerId: USER_EXT_REV.id,
          expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        },
        USER_RD_A,
      );
      expect(assigned.success).toBe(true);

      // Past expiresAt rejected
      await expect(
        controller.assignReviewer(
          {
            manuscriptRef: 'CAMBIUM-MS-100',
            title: 'Bad Expiry',
            authorId: USER_LEAD_A.id,
            reviewerId: USER_EXT_REV.id,
            expiresAt: new Date(Date.now() - 86_400_000).toISOString(),
          },
          USER_RD_A,
        ),
      ).rejects.toThrow(BadRequestException);

      // Cross-org RD_DIRECTOR cannot recordDecision on Org A assignment
      query.mockResolvedValueOnce([
        {
          id: 'assign-a',
          status: 'SUBMITTED',
          author_id: USER_LEAD_A.id,
          assigned_by: USER_RD_A.id,
          organization_id: ORG_A,
        },
      ]);
      await expect(
        controller.recordDecision('44444444-4444-4444-8444-444444444444', { decision: 'accept' }, USER_RD_B),
      ).rejects.toThrow(ForbiddenException);

      // Expired evaluation blocked
      query.mockResolvedValueOnce([
        {
          id: 'assign-exp',
          author_id: USER_LEAD_A.id,
          status: 'ASSIGNED',
          expires_at: new Date(Date.now() - 60_000).toISOString(),
        },
      ]);
      await expect(
        controller.submitEvaluation({ manuscriptRef: 'CAMBIUM-MS-100', verdict: 'accept' }, USER_EXT_REV),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Target C: OpportunitiesService ownership & org scoping (RSK-06)', () => {
    const makeOppService = (opp: any) => {
      const oppRepo = {
        findOne: vi.fn().mockResolvedValue(opp),
        save: vi.fn(async (o: any) => o),
        remove: vi.fn().mockResolvedValue(true),
      };
      return {
        service: new OpportunitiesService(oppRepo as any, {} as any, {} as any),
        oppRepo,
      };
    };

    it('fails closed when caller is omitted', async () => {
      const { service } = makeOppService({ id: 'opp-1', createdById: USER_LEAD_A.id, organizationId: ORG_A });
      await expect(service.update('opp-1', { title: 'Hacked' }, undefined)).rejects.toThrow(ForbiddenException);
      await expect(service.remove('opp-1', undefined)).rejects.toThrow(ForbiddenException);
    });

    it('blocks cross-org RD_DIRECTOR and null-org opportunity edits while allowing same-org RD_DIRECTOR, creator, and SuperAdmin', async () => {
      const orgAOpp = { id: 'opp-a', createdById: USER_LEAD_A.id, organizationId: ORG_A, tags: [] };
      const nullOrgOpp = { id: 'opp-global', createdById: null, organizationId: null, tags: [] };

      const s1 = makeOppService(orgAOpp);
      await expect(s1.service.update('opp-a', { title: 'Tamper' }, USER_RD_B)).rejects.toThrow(ForbiddenException);
      await expect(s1.service.remove('opp-a', USER_RD_B)).rejects.toThrow(ForbiddenException);
      await expect(s1.service.update('opp-a', { title: 'SameOrgOK' }, USER_RD_A)).resolves.toMatchObject({ success: true });
      await expect(s1.service.update('opp-a', { title: 'CreatorOK' }, USER_LEAD_A)).resolves.toMatchObject({ success: true });
      await expect(s1.service.update('opp-a', { title: 'SuperOK' }, USER_SUPER)).resolves.toMatchObject({ success: true });

      const s2 = makeOppService(nullOrgOpp);
      await expect(s2.service.update('opp-global', { title: 'Tamper' }, USER_RD_A)).rejects.toThrow(ForbiddenException);
      await expect(s2.service.update('opp-global', { title: 'SuperOK' }, USER_SUPER)).resolves.toMatchObject({ success: true });
    });
  });

  describe('Target D: ProjectsService visibility/status/grant authorization & DTO validation (RSK-14)', () => {
    it('rejects invalid visibility, status, targetGrantId, and non-string linkedDois in UpdateProjectDto', async () => {
      const bad = plainToInstance(UpdateProjectDto, {
        visibility: 'WORLD_READABLE',
        status: 'DELETED',
        targetGrantId: 'not-a-uuid',
        linkedDois: [123, '10.1000/ok'],
      });
      const errors = await validate(bad);
      const props = new Set(errors.map((e) => e.property));
      expect(props.has('visibility')).toBe(true);
      expect(props.has('status')).toBe(true);
      expect(props.has('targetGrantId')).toBe(true);
      expect(props.has('linkedDois')).toBe(true);
    });

    it('blocks accepted member from flipping visibility, status, or targetGrantId but allows title edit; logs CHANGED_VISIBILITY for owner', async () => {
      const savedLogs: any[] = [];
      const projectRepo = {
        findOne: vi.fn().mockResolvedValue({
          id: PROJ_A,
          ownerId: USER_LEAD_A.id,
          title: 'Private Study',
          visibility: 'PRIVATE',
          status: 'ACTIVE',
          targetGrantId: null,
          version: 1,
          members: [
            { userId: USER_MEMBER_A.id, creditRole: CRediTRole.CONTRIBUTOR, status: 'ACCEPTED' },
          ],
        }),
        save: vi.fn(async (p: any) => ({ ...p, version: (p.version || 1) + 1 })),
      };
      const logRepo = {
        create: vi.fn((d: any) => d),
        save: vi.fn(async (l: any) => {
          savedLogs.push(l);
          return l;
        }),
      };
      const service = new ProjectsService(
        projectRepo as any,
        {} as any,
        logRepo as any,
        {} as any,
        {} as any,
      );

      await expect(
        service.updateProject(PROJ_A, USER_MEMBER_A.id, { visibility: 'PUBLIC' }),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.updateProject(PROJ_A, USER_MEMBER_A.id, { status: 'ARCHIVED' }),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.updateProject(PROJ_A, USER_MEMBER_A.id, { targetGrantId: PROP_A }),
      ).rejects.toThrow(ForbiddenException);

      const memberEdit = await service.updateProject(PROJ_A, USER_MEMBER_A.id, {
        title: 'Updated Notes',
      });
      expect(memberEdit.success).toBe(true);

      const ownerFlip = await service.updateProject(PROJ_A, USER_LEAD_A.id, {
        visibility: 'PUBLIC',
      });
      expect(ownerFlip.success).toBe(true);
      expect(savedLogs.some((l) => l.action === 'CHANGED_VISIBILITY')).toBe(true);
    });
  });

  describe('Target E: FK ownership validation & fail-closed ExecutionCompliance (RSK-14)', () => {
    it('blocks cross-org departmentId, proposalId, and projectId links in FundingService & ProposalsService', async () => {
      const dsQuery = vi.fn(async (sql: string, params: any[]) => {
        if (sql.includes('FROM public.departments')) {
          return params[0] === DEPT_B ? [{ organization_id: ORG_B }] : [{ organization_id: ORG_A }];
        }
        if (sql.includes('FROM public.proposals')) {
          return params[0] === PROP_B
            ? [{ organization_id: ORG_B, lead_user_id: USER_RD_B.id }]
            : [{ organization_id: ORG_A, lead_user_id: USER_LEAD_A.id }];
        }
        if (sql.includes('FROM public.group_projects')) {
          return [{ id: PROJ_B, owner_id: USER_RD_B.id, owner_org_id: ORG_B }];
        }
        return [];
      });

      const funding = new FundingService(
        { create: vi.fn((d) => d), save: vi.fn(async (d) => d) } as any,
        { create: vi.fn((d) => d), save: vi.fn(async (d) => d) } as any,
        {} as any,
        undefined,
        { query: dsQuery } as any,
      );

      await expect(
        funding.createAccount(USER_LEAD_A, {
          departmentId: DEPT_B,
          grantNumber: 'G-1',
          funderName: 'NSF',
          title: 'Bad Dept',
          sanctionedAmount: 1000,
        }),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        funding.createAccount(USER_LEAD_A, {
          proposalId: PROP_B,
          grantNumber: 'G-2',
          funderName: 'NSF',
          title: 'Bad Prop',
          sanctionedAmount: 1000,
        }),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        funding.createAccount(USER_LEAD_A, {
          projectId: PROJ_B,
          grantNumber: 'G-3',
          funderName: 'NSF',
          title: 'Bad Proj',
          sanctionedAmount: 1000,
        }),
      ).rejects.toThrow(ForbiddenException);

      const proposals = new ProposalsService(
        { create: vi.fn((d) => d), save: vi.fn(async (d) => d) } as any,
        { create: vi.fn((d) => d), save: vi.fn(async (d) => d) } as any,
        {} as any,
        undefined,
        { query: dsQuery } as any,
      );

      await expect(
        proposals.createProposal(USER_LEAD_A, {
          departmentId: DEPT_B,
          title: 'Bad Dept Prop',
          funder: 'NSF',
          program: 'AI',
          requestedAmount: 500,
        } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('fails closed in ExecutionComplianceService.createRisk and createMilestone when policyService is absent', async () => {
      const exec = new ExecutionComplianceService(
        { create: vi.fn((d) => d), save: vi.fn(async (d) => d) } as any,
        { create: vi.fn((d) => d), save: vi.fn(async (d) => d) } as any,
        {} as any,
        undefined,
        undefined,
        undefined,
      );

      await expect(
        exec.createRisk(USER_LEAD_A, { projectId: PROJ_A, title: 'Risk' }),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        exec.createMilestone(USER_LEAD_A, { projectId: PROJ_A, title: 'Milestone' } as any),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Adversarial Review Fixes (B-1 through B-5)', () => {
    it('B-1: migration 023 uses cambium_actor_org_uuid(), R&DDirector, split RLS policies, and unique stage index', () => {
      const sql = readFileSync(
        resolve(__dirname, '../../database/migrations/023_slice2_resource_authz.sql'),
        'utf8',
      );
      expect(sql).not.toContain('app.current_organization_id');
      expect(sql).not.toContain("'RDDirector'");
      expect(sql).toContain('public.cambium_actor_org_uuid()');
      expect(sql).toContain("'R&DDirector'");
      expect(sql).toContain('proposal_reviewer_assignments_select');
      expect(sql).toContain('proposal_reviewer_assignments_manage');
      expect(sql).toContain('peer_review_assignments_select');
      expect(sql).toContain('peer_review_assignments_manage');
      expect(sql).toContain('peer_review_credit_matrices_select');
      expect(sql).toContain('peer_review_credit_matrices_manage');
      expect(sql).toContain('uq_proposal_reviews_stage');
    });

    it('B-2: assigned ExternalReviewer cannot submit INTERNAL or SUPERVISOR stage reviews', async () => {
      const proposalRepo = {
        findOne: vi.fn().mockResolvedValue({
          id: PROP_A,
          organizationId: ORG_A,
          departmentId: DEPT_A,
          leadUserId: USER_LEAD_A.id,
          status: 'INTERNAL_REVIEW',
        }),
      };
      const ds = {
        query: vi.fn().mockResolvedValue([{ id: 'pra-1', organization_id: ORG_A, status: 'ASSIGNED' }]),
      };
      const svc = new ProposalsService(proposalRepo as any, {} as any, {} as any, undefined, ds as any);
      await expect(
        svc.recordReviewDecision(PROP_A, USER_EXT_REV, {
          stage: 'INTERNAL',
          decision: 'APPROVED',
          comments: 'Bypass stage separation',
        }),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        svc.recordReviewDecision(PROP_A, USER_EXT_REV, {
          stage: 'SUPERVISOR',
          decision: 'APPROVED',
          comments: 'Bypass stage separation',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('B-3: submitForReview enforces transition allowlist and updateProposal blocks edits outside DRAFTING/REVISION_REQUESTED', async () => {
      const proposalRepo = {
        findOne: vi.fn(),
        save: vi.fn(async (p: any) => p),
      };
      const svc = new ProposalsService(proposalRepo as any, {} as any, {} as any);

      // Rejected terminal proposal cannot be resubmitted
      proposalRepo.findOne.mockResolvedValueOnce({
        id: PROP_A,
        organizationId: ORG_A,
        departmentId: DEPT_A,
        leadUserId: USER_LEAD_A.id,
        status: 'REJECTED',
      });
      await expect(
        svc.submitForReview(PROP_A, USER_LEAD_A, 'EXTERNAL_REVIEW'),
      ).rejects.toThrow(ConflictException);

      // Drafting proposal cannot skip directly to EXTERNAL_REVIEW
      proposalRepo.findOne.mockResolvedValueOnce({
        id: PROP_A,
        organizationId: ORG_A,
        departmentId: DEPT_A,
        leadUserId: USER_LEAD_A.id,
        status: 'DRAFTING',
      });
      await expect(
        svc.submitForReview(PROP_A, USER_LEAD_A, 'EXTERNAL_REVIEW'),
      ).rejects.toThrow(ConflictException);

      // Approved proposal cannot be edited by lead
      proposalRepo.findOne.mockResolvedValueOnce({
        id: PROP_A,
        organizationId: ORG_A,
        departmentId: DEPT_A,
        leadUserId: USER_LEAD_A.id,
        status: 'APPROVED',
      });
      await expect(
        svc.updateProposal(PROP_A, USER_LEAD_A, { title: 'Tamper Approved' }),
      ).rejects.toThrow(ConflictException);
    });

    it('B-4 & COI: submitEvaluation locks FOR UPDATE and aborts on concurrent DECIDED/expired update; recordDecision blocks reviewer self-decision; assignReviewer blocks self-assignment as author', async () => {
      const query = vi.fn();
      const controller = new PeerReviewController({ query } as any);

      // Concurrent DECIDED/revoked between SELECT and UPDATE using TypeORM [[], 0] tuple -> ConflictException
      query
        .mockResolvedValueOnce([{ id: 'assign-race', author_id: USER_LEAD_A.id, status: 'ASSIGNED', expires_at: null }])
        .mockResolvedValueOnce([{ id: 'eval-1', verdict: 'accept' }])
        .mockResolvedValueOnce([[], 0]);
      await expect(
        controller.submitEvaluation({ manuscriptRef: 'CAMBIUM-MS-RACE', verdict: 'accept' }, USER_EXT_REV),
      ).rejects.toThrow(ConflictException);
      expect(query.mock.calls[0][0]).toContain('FOR UPDATE');
      expect(query.mock.calls[2][0]).toContain("status IN ('ASSIGNED', 'SUBMITTED')");

      // recordDecision rejects TypeORM [[], 0] tuple on concurrent replay and unwraps [[row], 1] on success
      query
        .mockResolvedValueOnce([
          {
            id: 'assign-replay',
            status: 'SUBMITTED',
            author_id: USER_LEAD_A.id,
            reviewer_id: USER_EXT_REV.id,
            assigned_by: USER_RD_A.id,
            organization_id: ORG_A,
          },
        ])
        .mockResolvedValueOnce([[], 0]);
      await expect(
        controller.recordDecision('44444444-4444-4444-8444-444444444444', { decision: 'accept' }, USER_RD_A),
      ).rejects.toThrow(ConflictException);

      query
        .mockResolvedValueOnce([
          {
            id: 'assign-ok-tuple',
            status: 'SUBMITTED',
            author_id: USER_LEAD_A.id,
            reviewer_id: USER_EXT_REV.id,
            assigned_by: USER_RD_A.id,
            organization_id: ORG_A,
          },
        ])
        .mockResolvedValueOnce([[{ id: 'assign-ok-tuple', status: 'DECIDED', decision: 'accept' }], 1]);
      const okDecision = await controller.recordDecision(
        '44444444-4444-4444-8444-444444444444',
        { decision: 'accept' },
        USER_RD_A,
      );
      expect(okDecision.data).toEqual({ id: 'assign-ok-tuple', status: 'DECIDED', decision: 'accept' });

      // Editor cannot record decision on their own review
      query.mockResolvedValueOnce([
        {
          id: 'assign-coi',
          status: 'SUBMITTED',
          author_id: USER_LEAD_A.id,
          reviewer_id: USER_RD_A.id,
          assigned_by: USER_RD_A.id,
          organization_id: ORG_A,
        },
      ]);
      await expect(
        controller.recordDecision('44444444-4444-4444-8444-444444444444', { decision: 'accept' }, USER_RD_A),
      ).rejects.toThrow(ForbiddenException);

      // Editor cannot assign a reviewer to their own manuscript
      await expect(
        controller.assignReviewer(
          {
            manuscriptRef: 'CAMBIUM-MS-SELF',
            title: 'Own Paper',
            authorId: USER_RD_A.id,
            reviewerId: USER_EXT_REV.id,
          },
          USER_RD_A,
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
