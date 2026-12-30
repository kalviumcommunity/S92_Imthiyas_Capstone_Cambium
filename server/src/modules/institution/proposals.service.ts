import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Proposal, ProposalStatus } from './entities/proposal.entity';
import { ProposalRevision } from './entities/proposal-revision.entity';
import { ProposalReview } from './entities/proposal-review.entity';
import { CreateProposalDto, UpdateProposalDto, CreateProposalReviewDto } from './dto/institution.dto';
import { OutboxService } from '../../common/outbox/outbox.service';
import {
  assertTenantRecordAccess,
  isInstitutionWideRole,
  validateInstitutionLinkedFks,
} from './institution-access.util';
import type { AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';

const REVIEWABLE_STATUSES_BY_STAGE: Record<'SUPERVISOR' | 'INTERNAL' | 'EXTERNAL', readonly ProposalStatus[]> = {
  SUPERVISOR: ['SUPERVISOR_REVIEW', 'INTERNAL_REVIEW'],
  INTERNAL: ['INTERNAL_REVIEW', 'REVISION_REQUESTED'],
  EXTERNAL: ['EXTERNAL_REVIEW'],
};

const ALLOWED_SUBMISSION_TRANSITIONS: Record<ProposalStatus, readonly ProposalStatus[]> = {
  DRAFTING: ['SUPERVISOR_REVIEW', 'INTERNAL_REVIEW'],
  REVISION_REQUESTED: ['SUPERVISOR_REVIEW', 'INTERNAL_REVIEW'],
  SUPERVISOR_REVIEW: ['INTERNAL_REVIEW'],
  INTERNAL_REVIEW: ['EXTERNAL_REVIEW'],
  EXTERNAL_REVIEW: [],
  APPROVED: [],
  SUBMITTED: [],
  REJECTED: [],
};

const TERMINAL_PROPOSAL_STATUSES = new Set<ProposalStatus>(['APPROVED', 'SUBMITTED', 'REJECTED']);

@Injectable()
export class ProposalsService {
  constructor(
    @InjectRepository(Proposal)
    private readonly proposalRepo: Repository<Proposal>,
    @InjectRepository(ProposalRevision)
    private readonly revisionRepo: Repository<ProposalRevision>,
    @InjectRepository(ProposalReview)
    private readonly reviewRepo: Repository<ProposalReview>,
    @Optional() private readonly outboxService?: OutboxService,
    @Optional() private readonly dataSource?: DataSource,
  ) {}

  private async assertActiveExternalAssignment(
    proposalId: string,
    reviewerId: string,
    proposalOrgId: string | null | undefined,
    allowedStatuses: readonly string[],
    queryFn?: (sql: string, params?: any[]) => Promise<any>,
  ): Promise<{ id: string; organization_id?: string | null; status: string; expires_at?: string | Date | null }> {
    const run = queryFn ?? (this.dataSource ? (sql: string, params?: any[]) => this.dataSource!.query(sql, params) : null);
    if (!run) {
      throw new ForbiddenException('Reviewer assignment verification unavailable.');
    }
    const rows = await run(
      `SELECT id, organization_id, status, expires_at
       FROM public.proposal_reviewer_assignments
       WHERE proposal_id = $1
         AND reviewer_id = $2
         AND status = ANY($3::varchar[])
         AND revoked_at IS NULL
         AND (expires_at IS NULL OR expires_at > NOW())
       LIMIT 1`,
      [proposalId, reviewerId, allowedStatuses],
    );
    const assignment = rows?.[0];
    if (!assignment) {
      throw new ForbiddenException(
        'Access denied: no active, unexpired reviewer assignment found for this proposal.',
      );
    }
    if (
      assignment.expires_at &&
      new Date(assignment.expires_at).getTime() <= Date.now()
    ) {
      throw new ForbiddenException('Access denied: reviewer assignment has expired.');
    }
    if (
      proposalOrgId &&
      (!assignment.organization_id || assignment.organization_id !== proposalOrgId)
    ) {
      throw new ForbiddenException(
        'Access denied: reviewer assignment does not match the proposal institution.',
      );
    }
    return assignment;
  }

  async listProposals(user: AuthenticatedUser) {
    const qb = this.proposalRepo.createQueryBuilder('p').orderBy('p.updatedAt', 'DESC');

    if (user.role === UserRole.EXTERNAL_REVIEWER) {
      if (!this.dataSource) {
        return { success: true, count: 0, data: [] };
      }
      qb.innerJoin(
        'proposal_reviewer_assignments',
        'pra',
        `pra.proposal_id = p.id
         AND pra.reviewer_id = :uid
         AND pra.status IN ('ASSIGNED', 'SUBMITTED')
         AND pra.revoked_at IS NULL
         AND (pra.expires_at IS NULL OR pra.expires_at > NOW())
         AND (p.organization_id IS NULL OR pra.organization_id = p.organization_id)`,
        { uid: user.id },
      ).andWhere(`p.status <> 'DRAFTING'`);
      const data = await qb.getMany();
      return { success: true, count: data.length, data };
    }

    if (user.role !== UserRole.SUPER_ADMIN) {
      if (!user.organizationId) {
        return { success: true, count: 0, data: [] };
      }
      qb.andWhere('p.organization_id = :orgId', { orgId: user.organizationId });
    } else if (user.organizationId) {
      qb.andWhere('p.organization_id = :orgId', { orgId: user.organizationId });
    }

    if (!isInstitutionWideRole(user.role)) {
      if (user.role === UserRole.DEPARTMENT_HEAD && user.departmentId) {
        qb.andWhere('p.department_id = :deptId', { deptId: user.departmentId });
      } else {
        qb.andWhere('p.lead_user_id = :uid', { uid: user.id });
      }
    }

    const data = await qb.getMany();
    return { success: true, count: data.length, data };
  }

  async getProposalDetails(id: string, user: AuthenticatedUser) {
    const proposal = await this.proposalRepo.findOne({ where: { id } });
    if (!proposal) throw new NotFoundException(`Proposal ${id} not found.`);

    if (user.role === UserRole.EXTERNAL_REVIEWER) {
      if (proposal.status === 'DRAFTING') {
        throw new ForbiddenException('External reviewers cannot view unsubmitted drafting proposals.');
      }
      await this.assertActiveExternalAssignment(
        proposal.id,
        user.id,
        proposal.organizationId,
        ['ASSIGNED', 'SUBMITTED'],
      );
      const ownReviews = await this.reviewRepo.find({
        where: { proposalId: id, reviewerId: user.id },
        order: { createdAt: 'DESC' },
      });
      return {
        success: true,
        data: { ...proposal, revisions: [], reviews: ownReviews },
      };
    } else {
      assertTenantRecordAccess(
        user,
        {
          organizationId: proposal.organizationId,
          departmentId: proposal.departmentId,
          ownerUserId: proposal.leadUserId,
        },
        'research proposal',
      );
    }

    const [revisions, reviews] = await Promise.all([
      this.revisionRepo.find({ where: { proposalId: id }, order: { version: 'DESC' } }),
      this.reviewRepo.find({ where: { proposalId: id }, order: { createdAt: 'DESC' } }),
    ]);

    return {
      success: true,
      data: { ...proposal, revisions, reviews },
    };
  }

  async createProposal(user: AuthenticatedUser, dto: CreateProposalDto) {
    await validateInstitutionLinkedFks(this.dataSource, user, {
      departmentId: dto.departmentId,
      projectId: dto.projectId,
    });

    const execute = async (pRepo: Repository<Proposal>, revRepo: Repository<ProposalRevision>) => {
      const created = await pRepo.save(
        pRepo.create({
          organizationId: user.organizationId || null,
          departmentId: dto.departmentId || user.departmentId || null,
          projectId: dto.projectId || null,
          opportunityId: dto.opportunityId || null,
          leadUserId: user.id,
          title: dto.title,
          funder: dto.funder,
          program: dto.program,
          requestedAmount: String(dto.requestedAmount ?? 0),
          currency: dto.currency || 'INR',
          deadline: dto.deadline ? new Date(dto.deadline) : null,
          status: 'DRAFTING',
          aims: dto.aims || '',
          significance: dto.significance || '',
          methodology: dto.methodology || '',
          timelineSummary: dto.timelineSummary || '',
          budgetBreakdownText: dto.budgetBreakdownText || '',
          keywords: dto.keywords || [],
        }),
      );

      await revRepo.save(
        revRepo.create({
          proposalId: created.id,
          version: created.version || 1,
          editedById: user.id,
          summaryOfChanges: 'Initial proposal draft created',
          snapshot: {
            title: created.title,
            aims: created.aims,
            methodology: created.methodology,
            requestedAmount: created.requestedAmount,
          },
        }),
      );
      return created;
    };

    const proposal = this.dataSource
      ? await this.dataSource.transaction(async (m) => {
          const saved = await execute(m.getRepository(Proposal), m.getRepository(ProposalRevision));
          if (this.outboxService) {
            await this.outboxService.emitWithinTransaction(m, 'proposals', saved.id, 'PROPOSAL_CREATED', {
              proposalId: saved.id,
              userId: user.id,
              departmentId: saved.departmentId,
              title: saved.title,
            });
          }
          return saved;
        })
      : await execute(this.proposalRepo, this.revisionRepo);

    return { success: true, message: 'Proposal created.', data: proposal };
  }

  async updateProposal(id: string, user: AuthenticatedUser, dto: UpdateProposalDto) {
    const existing = await this.proposalRepo.findOne({ where: { id } });
    if (!existing) throw new NotFoundException(`Proposal ${id} not found.`);

    assertTenantRecordAccess(
      user,
      {
        organizationId: existing.organizationId,
        departmentId: existing.departmentId,
        ownerUserId: existing.leadUserId,
      },
      'research proposal',
    );

    if (
      user.role !== UserRole.SUPER_ADMIN &&
      existing.status !== 'DRAFTING' &&
      existing.status !== 'REVISION_REQUESTED'
    ) {
      throw new ConflictException(
        `Proposal in status '${existing.status}' cannot be edited. Only DRAFTING or REVISION_REQUESTED proposals may be modified.`,
      );
    }

    if (dto.version !== undefined && existing.version !== dto.version) {
      throw new ConflictException(
        `Proposal version conflict (server v${existing.version}, submitted v${dto.version}). Refresh before saving.`,
      );
    }

    if (dto.title !== undefined) existing.title = dto.title;
    if (dto.funder !== undefined) existing.funder = dto.funder;
    if (dto.program !== undefined) existing.program = dto.program;
    if (dto.requestedAmount !== undefined) existing.requestedAmount = String(dto.requestedAmount);
    if (dto.currency !== undefined) existing.currency = dto.currency;
    if (dto.deadline !== undefined) existing.deadline = dto.deadline ? new Date(dto.deadline) : null;
    if (dto.aims !== undefined) existing.aims = dto.aims;
    if (dto.significance !== undefined) existing.significance = dto.significance;
    if (dto.methodology !== undefined) existing.methodology = dto.methodology;
    if (dto.timelineSummary !== undefined) existing.timelineSummary = dto.timelineSummary;
    if (dto.budgetBreakdownText !== undefined) existing.budgetBreakdownText = dto.budgetBreakdownText;
    if (dto.keywords !== undefined) existing.keywords = dto.keywords;

    const executeSave = async (pRepo: Repository<Proposal>, revRepo: Repository<ProposalRevision>) => {
      const saved = await pRepo.save(existing);
      await revRepo.save(
        revRepo.create({
          proposalId: saved.id,
          version: saved.version,
          editedById: user.id,
          summaryOfChanges: dto.summaryOfChanges || `Saved revision v${saved.version}`,
          snapshot: {
            title: saved.title,
            aims: saved.aims,
            methodology: saved.methodology,
            requestedAmount: saved.requestedAmount,
          },
        }),
      );
      return saved;
    };

    const updated = this.dataSource
      ? await this.dataSource.transaction(async (m) => {
          const saved = await executeSave(m.getRepository(Proposal), m.getRepository(ProposalRevision));
          if (this.outboxService) {
            await this.outboxService.emitWithinTransaction(m, 'proposals', saved.id, 'PROPOSAL_UPDATED', {
              proposalId: saved.id,
              version: saved.version,
              userId: user.id,
            });
          }
          return saved;
        })
      : await executeSave(this.proposalRepo, this.revisionRepo);

    return { success: true, message: 'Proposal revision persisted.', data: updated };
  }

  async submitForReview(id: string, user: AuthenticatedUser, stage: ProposalStatus = 'SUPERVISOR_REVIEW') {
    const proposal = await this.proposalRepo.findOne({ where: { id } });
    if (!proposal) throw new NotFoundException(`Proposal ${id} not found.`);
    assertTenantRecordAccess(
      user,
      {
        organizationId: proposal.organizationId,
        departmentId: proposal.departmentId,
        ownerUserId: proposal.leadUserId,
      },
      'research proposal',
    );

    const assertTransition = (current: ProposalStatus) => {
      if (TERMINAL_PROPOSAL_STATUSES.has(current)) {
        throw new ConflictException(
          `Proposal in terminal status '${current}' cannot be resubmitted for review.`,
        );
      }
      const allowed = ALLOWED_SUBMISSION_TRANSITIONS[current] || [];
      if (!allowed.includes(stage)) {
        throw new ConflictException(
          `Invalid proposal transition from '${current}' to '${stage}'.`,
        );
      }
      if (
        (current === 'SUPERVISOR_REVIEW' || current === 'INTERNAL_REVIEW') &&
        user.role !== UserRole.SUPER_ADMIN &&
        proposal.leadUserId === user.id
      ) {
        throw new ForbiddenException(
          'Only a supervisory or editorial reviewer can advance a proposal between review stages.',
        );
      }
    };

    assertTransition(proposal.status);

    const saved = this.dataSource
      ? await this.dataSource.transaction(async (m) => {
          const pRepo = m.getRepository(Proposal);
          const locked =
            typeof pRepo.createQueryBuilder === 'function'
              ? await pRepo
                  .createQueryBuilder('p')
                  .setLock('pessimistic_write')
                  .where('p.id = :id', { id })
                  .getOne()
              : await pRepo.findOne({ where: { id } });
          if (!locked) throw new NotFoundException(`Proposal ${id} not found.`);
          assertTransition(locked.status);
          locked.status = stage;
          const updated = await pRepo.save(locked);
          if (this.outboxService) {
            await this.outboxService.emitWithinTransaction(
              m,
              'proposals',
              updated.id,
              'PROPOSAL_SUBMITTED_FOR_REVIEW',
              {
                proposalId: updated.id,
                status: updated.status,
                userId: updated.leadUserId,
              },
            );
          }
          return updated;
        })
      : await (async () => {
          proposal.status = stage;
          const updated = await this.proposalRepo.save(proposal);
          await this.outboxService?.emit('proposals', updated.id, 'PROPOSAL_SUBMITTED_FOR_REVIEW', {
            proposalId: updated.id,
            status: updated.status,
            userId: updated.leadUserId,
          });
          return updated;
        })();

    return { success: true, message: `Proposal submitted to ${stage}.`, data: saved };
  }

  async recordReviewDecision(id: string, reviewer: AuthenticatedUser, dto: CreateProposalReviewDto) {
    const allowedReviewerRoles = new Set<string>([
      UserRole.SUPER_ADMIN,
      UserRole.UNIVERSITY_LEADERSHIP,
      UserRole.RD_DIRECTOR,
      UserRole.DEPARTMENT_HEAD,
      UserRole.PI,
      UserRole.EXTERNAL_REVIEWER,
      UserRole.COMPLIANCE_OFFICER,
    ]);
    if (!reviewer.role || !allowedReviewerRoles.has(reviewer.role)) {
      throw new ForbiddenException('Insufficient authority to record proposal review decisions.');
    }

    if (reviewer.role === UserRole.EXTERNAL_REVIEWER && dto.stage !== 'EXTERNAL') {
      throw new ForbiddenException('External reviewers may only submit EXTERNAL stage reviews.');
    }

    const proposal = await this.proposalRepo.findOne({ where: { id } });
    if (!proposal) throw new NotFoundException(`Proposal ${id} not found.`);

    if (proposal.leadUserId === reviewer.id && reviewer.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Conflict of interest: proposal leads cannot review their own submission.');
    }

    const isExternalFlow =
      reviewer.role === UserRole.EXTERNAL_REVIEWER ||
      (dto.stage === 'EXTERNAL' && reviewer.role !== UserRole.SUPER_ADMIN);

    const assertReviewableStatus = (status: ProposalStatus) => {
      if (status === 'DRAFTING') {
        if (isExternalFlow) {
          throw new ForbiddenException('External reviewers cannot review unsubmitted drafting proposals.');
        }
        throw new ConflictException('Drafting proposals cannot be reviewed until submitted.');
      }
      const allowedStatuses = REVIEWABLE_STATUSES_BY_STAGE[dto.stage];
      if (!allowedStatuses || !allowedStatuses.includes(status)) {
        throw new ConflictException(
          `Proposal in status '${status}' cannot receive a '${dto.stage}' review decision.`,
        );
      }
    };

    assertReviewableStatus(proposal.status);

    let externalAssignmentId: string | null = null;
    if (isExternalFlow) {
      const assignment = await this.assertActiveExternalAssignment(
        proposal.id,
        reviewer.id,
        proposal.organizationId,
        ['ASSIGNED'],
      );
      externalAssignmentId = assignment.id;
    } else {
      assertTenantRecordAccess(
        reviewer,
        { organizationId: proposal.organizationId, departmentId: proposal.departmentId },
        'proposal review',
      );
    }

    const nextStatus: ProposalStatus =
      dto.decision === 'APPROVED'
        ? dto.stage === 'SUPERVISOR'
          ? 'INTERNAL_REVIEW'
          : 'APPROVED'
        : dto.decision === 'REVISION_REQUESTED'
        ? 'REVISION_REQUESTED'
        : 'REJECTED';

    const saveReview = async (
      pRepo: Repository<Proposal>,
      rRepo: Repository<ProposalReview>,
      queryFn?: (sql: string, params?: any[]) => Promise<any>,
    ) => {
      const targetProposal =
        typeof pRepo.createQueryBuilder === 'function'
          ? await pRepo
              .createQueryBuilder('p')
              .setLock('pessimistic_write')
              .where('p.id = :id', { id })
              .getOne()
          : proposal;
      if (!targetProposal) {
        throw new NotFoundException(`Proposal ${id} not found.`);
      }
      assertReviewableStatus(targetProposal.status);

      if (typeof rRepo.findOne === 'function') {
        const duplicate = await rRepo.findOne({
          where: { proposalId: id, reviewerId: reviewer.id, stage: dto.stage },
        });
        if (duplicate) {
          throw new ConflictException(
            `You have already submitted a '${dto.stage}' review for this proposal.`,
          );
        }
      }

      if (externalAssignmentId && queryFn) {
        const marked = await queryFn(
          `UPDATE public.proposal_reviewer_assignments
           SET status = 'SUBMITTED', updated_at = NOW()
           WHERE id = $1 AND status = 'ASSIGNED' AND revoked_at IS NULL
             AND (expires_at IS NULL OR expires_at > NOW())
           RETURNING id`,
          [externalAssignmentId],
        );
        const markedRows = Array.isArray(marked) && Array.isArray(marked[0])
          ? marked[0]
          : Array.isArray(marked)
          ? marked
          : [];
        if (!markedRows[0]) {
          throw new ConflictException(
            'Reviewer assignment is no longer active; review was not recorded.',
          );
        }
      }

      targetProposal.status = nextStatus;
      const savedProp = await pRepo.save(targetProposal);
      let rev: ProposalReview;
      try {
        rev = await rRepo.save(
          rRepo.create({
            proposalId: id,
            reviewerId: reviewer.id,
            stage: dto.stage,
            decision: dto.decision,
            rubricScore: dto.rubricScore,
            comments: dto.comments,
          }),
        );
      } catch (err: any) {
        if (err?.code === '23505' || err?.driverError?.code === '23505') {
          throw new ConflictException(
            `You have already submitted a '${dto.stage}' review for this proposal.`,
          );
        }
        throw err;
      }
      return { proposal: savedProp, review: rev };
    };

    const result = this.dataSource
      ? await this.dataSource.transaction(async (m) => {
          const out = await saveReview(
            m.getRepository(Proposal),
            m.getRepository(ProposalReview),
            (sql, params) => m.query(sql, params),
          );
          if (this.outboxService) {
            await this.outboxService.emitWithinTransaction(m, 'proposals', id, 'PROPOSAL_REVIEW_RECORDED', {
              proposalId: id,
              userId: proposal.leadUserId,
              stage: dto.stage,
              decision: dto.decision,
              status: nextStatus,
            });
          }
          return out;
        })
      : await saveReview(this.proposalRepo, this.reviewRepo);

    return { success: true, data: result };
  }
}
