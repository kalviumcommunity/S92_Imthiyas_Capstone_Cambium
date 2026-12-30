import {
  Injectable,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Organization } from './entities/organization.entity';
import { Department } from './entities/department.entity';
import { Proposal } from './entities/proposal.entity';
import { FundingAccount } from './entities/funding-account.entity';
import { ProjectMilestone } from './entities/project-milestone.entity';
import { ComplianceProtocol } from './entities/compliance-protocol.entity';
import {
  InstitutionMembership,
  InstitutionMembershipStatus,
} from './entities/institution-membership.entity';
import { GroupProject } from '../projects/entities/group-project.entity';
import { ProjectMember } from '../projects/entities/project-member.entity';
import { User, UserRole } from '../users/entities/user.entity';
import { CreateDepartmentDto, OffboardMemberDto } from './dto/institution.dto';
import { isInstitutionWideRole } from './institution-access.util';
import { ChatGateway } from '../chat/chat.gateway';
import type { AuthenticatedUser } from '../auth/guards/jwt-auth.guard';

@Injectable()
export class InstitutionService {
  constructor(
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(Department)
    private readonly deptRepo: Repository<Department>,
    @InjectRepository(Proposal)
    private readonly proposalRepo: Repository<Proposal>,
    @InjectRepository(FundingAccount)
    private readonly fundingRepo: Repository<FundingAccount>,
    @InjectRepository(ProjectMilestone)
    private readonly milestoneRepo: Repository<ProjectMilestone>,
    @InjectRepository(ComplianceProtocol)
    private readonly protocolRepo: Repository<ComplianceProtocol>,
    @InjectRepository(GroupProject)
    private readonly projectRepo: Repository<GroupProject>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @Optional()
    @InjectRepository(InstitutionMembership)
    private readonly membershipRepo?: Repository<InstitutionMembership>,
    @Optional()
    @InjectRepository(ProjectMember)
    private readonly projectMemberRepo?: Repository<ProjectMember>,
    @Optional()
    private readonly chatGateway?: ChatGateway,
    @Optional()
    private readonly dataSource?: DataSource,
  ) {}

  async listDepartments(user: AuthenticatedUser) {
    if (user.role !== UserRole.SUPER_ADMIN && !user.organizationId) {
      return { success: true, count: 0, data: [] };
    }
    const where: any = {};
    if (user.organizationId) {
      where.organizationId = user.organizationId;
    }
    if (user.role === UserRole.DEPARTMENT_HEAD && user.departmentId) {
      where.id = user.departmentId;
    }
    const departments = await this.deptRepo.find({ where, order: { name: 'ASC' } });
    return { success: true, count: departments.length, data: departments };
  }

  async createDepartment(user: AuthenticatedUser, dto: CreateDepartmentDto) {
    if (
      ![UserRole.SUPER_ADMIN, UserRole.UNIVERSITY_LEADERSHIP, UserRole.RD_DIRECTOR].includes(
        user.role as UserRole,
      )
    ) {
      throw new ForbiddenException('Only University Leadership or R&D Directors may register departments.');
    }

    let orgId =
      user.role === UserRole.SUPER_ADMIN
        ? dto.organizationId || user.organizationId
        : user.organizationId;
    if (dto.organizationId && user.role !== UserRole.SUPER_ADMIN && user.organizationId && dto.organizationId !== user.organizationId) {
      throw new ForbiddenException('Cannot register departments under an external organization.');
    }
    if (!orgId) {
      throw new BadRequestException(
        'An organizationId is required before registering a department.',
      );
    }

    const dept = await this.deptRepo.save(
      this.deptRepo.create({
        organizationId: orgId,
        name: dto.name,
        code: dto.code.toUpperCase(),
        annualBudgetCap: String(dto.annualBudgetCap ?? 0),
        currency: dto.currency || 'INR',
      }),
    );

    return { success: true, data: dept };
  }

  /**
   * Executive Institutional Command Center KPI summary.
   * Explicitly separates funding requested, approved, sanctioned, received, committed, spent, and available.
   */
  async getCommandCentreOverview(user: AuthenticatedUser) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    const orgId = user.organizationId || null;
    const deptFilter =
      user.role === UserRole.DEPARTMENT_HEAD && user.departmentId ? user.departmentId : null;
    const ownerFilter = !isInstitutionWideRole(user.role) && !deptFilter ? user.id : null;

    // Fail closed for non-SuperAdmin institution-wide or department-head roles lacking organization context
    if (!isSuperAdmin && (isInstitutionWideRole(user.role) || user.role === UserRole.DEPARTMENT_HEAD) && !orgId) {
      throw new ForbiddenException(
        'An active institutional organization context is required for institution overview.',
      );
    }

    const loadMilestones = async () => {
      if (deptFilter) {
        return this.milestoneRepo
          .createQueryBuilder('m')
          .innerJoin(
            'departments',
            'd',
            'd.id = m.department_id AND d.id = :deptFilter AND d.organization_id = :orgId',
            { deptFilter, orgId },
          )
          .getMany();
      }
      if (ownerFilter) {
        return this.milestoneRepo.find({ where: { ownerId: ownerFilter } });
      }
      if (isSuperAdmin && !orgId) {
        return this.milestoneRepo.find();
      }
      return this.milestoneRepo
        .createQueryBuilder('m')
        .innerJoin('departments', 'd', 'd.id = m.department_id AND d.organization_id = :orgId', {
          orgId,
        })
        .getMany();
    };

    const loadProjects = async () => {
      if (ownerFilter) {
        return this.projectRepo.find({ where: { ownerId: ownerFilter } });
      }
      if (isSuperAdmin && !orgId) {
        return this.projectRepo.find();
      }
      return this.projectRepo
        .createQueryBuilder('p')
        .innerJoin('users', 'u', 'u.id = p.owner_id AND u.organization_id = :orgId', {
          orgId,
        })
        .getMany();
    };

    const [departments, proposals, fundingAccounts, milestones, protocols, projects, usersCount] =
      await Promise.all([
        deptFilter
          ? this.deptRepo.find({ where: { id: deptFilter, ...(orgId ? { organizationId: orgId } : {}) } })
          : ownerFilter
          ? Promise.resolve([])
          : isSuperAdmin && !orgId
          ? this.deptRepo.find()
          : this.deptRepo.find({ where: { organizationId: orgId! } }),
        deptFilter
          ? this.proposalRepo.find({ where: { departmentId: deptFilter, ...(orgId ? { organizationId: orgId } : {}) } })
          : ownerFilter
          ? this.proposalRepo.find({ where: { leadUserId: ownerFilter } })
          : isSuperAdmin && !orgId
          ? this.proposalRepo.find()
          : this.proposalRepo.find({ where: { organizationId: orgId! } }),
        deptFilter
          ? this.fundingRepo.find({ where: { departmentId: deptFilter, ...(orgId ? { organizationId: orgId } : {}) } })
          : ownerFilter
          ? this.fundingRepo.find({ where: { piUserId: ownerFilter } })
          : isSuperAdmin && !orgId
          ? this.fundingRepo.find()
          : this.fundingRepo.find({ where: { organizationId: orgId! } }),
        loadMilestones(),
        deptFilter
          ? this.protocolRepo.find({ where: { departmentId: deptFilter, ...(orgId ? { organizationId: orgId } : {}) } })
          : ownerFilter
          ? this.protocolRepo.find({ where: { piUserId: ownerFilter } })
          : isSuperAdmin && !orgId
          ? this.protocolRepo.find()
          : this.protocolRepo.find({ where: { organizationId: orgId! } }),
        loadProjects(),
        ownerFilter
          ? Promise.resolve(1)
          : isSuperAdmin && !orgId
          ? this.userRepo.count()
          : this.userRepo.count({ where: { organizationId: orgId! } }),
      ]);

    const fundingTotals = fundingAccounts.reduce(
      (acc, fa) => {
        const req = Number(fa.requestedAmount || 0);
        const app = Number(fa.approvedAmount || 0);
        const sanc = Number(fa.sanctionedAmount || 0);
        const rec = Number(fa.receivedAmount || 0);
        const comm = Number(fa.committedAmount || 0);
        const spent = Number(fa.spentAmount || 0);
        acc.requestedAmount += req;
        acc.approvedAmount += app;
        acc.sanctionedAmount += sanc;
        acc.receivedAmount += rec;
        acc.committedAmount += comm;
        acc.spentAmount += spent;
        acc.availableAmount += Math.max(0, sanc - comm - spent);
        return acc;
      },
      {
        requestedAmount: 0,
        approvedAmount: 0,
        sanctionedAmount: 0,
        receivedAmount: 0,
        committedAmount: 0,
        spentAmount: 0,
        availableAmount: 0,
      },
    );

    const submittedProposals = proposals.filter((p) => p.status !== 'DRAFTING').length;
    const approvedProposals = proposals.filter(
      (p) => p.status === 'APPROVED' || p.status === 'SUBMITTED',
    ).length;
    const grantSuccessRate =
      submittedProposals > 0 ? Math.round((approvedProposals / submittedProposals) * 100) : 0;

    const now = Date.now();
    const delayedMilestones = milestones.filter(
      (m) => m.status !== 'COMPLETED' && m.dueDate && new Date(m.dueDate).getTime() < now,
    ).length;

    const departmentPerformance = departments.map((dept) => {
      const deptFunds = fundingAccounts.filter((f) => f.departmentId === dept.id);
      const sanctioned = deptFunds.reduce((s, f) => s + Number(f.sanctionedAmount || 0), 0);
      const spent = deptFunds.reduce((s, f) => s + Number(f.spentAmount || 0), 0);
      const deptProposals = proposals.filter((p) => p.departmentId === dept.id).length;
      const deptMilestones = milestones.filter((m) => m.departmentId === dept.id);
      return {
        id: dept.id,
        name: dept.name,
        code: dept.code,
        currency: dept.currency,
        sanctionedAmount: sanctioned,
        spentAmount: spent,
        utilizationPercent: sanctioned > 0 ? Math.round((spent / sanctioned) * 100) : 0,
        proposalsCount: deptProposals,
        completedMilestones: deptMilestones.filter((m) => m.status === 'COMPLETED').length,
        totalMilestones: deptMilestones.length,
      };
    });

    return {
      success: true,
      generatedAt: new Date().toISOString(),
      scope: deptFilter ? 'DEPARTMENT' : ownerFilter ? 'INDIVIDUAL' : 'INSTITUTION',
      metrics: {
        activeProjects: projects.filter((p) => p.status === 'ACTIVE').length,
        totalProjects: projects.length,
        activeResearchers: usersCount,
        proposalsUnderReview: proposals.filter((p) =>
          ['SUPERVISOR_REVIEW', 'INTERNAL_REVIEW', 'EXTERNAL_REVIEW'].includes(p.status),
        ).length,
        totalProposals: proposals.length,
        grantSuccessRatePercent: grantSuccessRate,
        completedMilestones: milestones.filter((m) => m.status === 'COMPLETED').length,
        delayedOrAtRiskMilestones: delayedMilestones + milestones.filter((m) => m.status === 'AT_RISK').length,
        approvedProtocols: protocols.filter((c) => c.status === 'APPROVED').length,
        pendingProtocols: protocols.filter((c) => ['SUBMITTED', 'UNDER_REVIEW'].includes(c.status)).length,
      },
      financialGovernance: fundingTotals,
      departmentPerformance,
      kpiDefinitions: {
        grantSuccessRatePercent: 'approvedOrSubmittedProposals / nonDraftProposals * 100',
        availableAmount: 'SUM(MAX(0, sanctionedAmount - committedAmount - spentAmount))',
        utilizationPercent: 'spentAmount / sanctionedAmount * 100',
      },
    };
  }

  /**
   * Institutional Member Offboarding Cascade:
   * - Enforces tenant isolation (caller can only offboard within their own organization unless SUPER_ADMIN)
   * - Revokes InstitutionMembership, clears User.organizationId/departmentId, bumps tokenVersion
   * - Removes organization-scoped workspace memberships and disconnects active WebSocket sessions
   */
  async offboardMember(caller: AuthenticatedUser, dto: OffboardMemberDto) {
    if (
      ![UserRole.SUPER_ADMIN, UserRole.UNIVERSITY_LEADERSHIP, UserRole.RD_DIRECTOR].includes(
        caller.role as UserRole,
      )
    ) {
      throw new ForbiddenException('Only University Leadership or R&D Directors may offboard members.');
    }

    if (dto.userId === caller.id) {
      throw new BadRequestException('Cannot offboard your own active administrator account.');
    }

    const targetOrgId =
      caller.role === UserRole.SUPER_ADMIN
        ? dto.organizationId || caller.organizationId
        : caller.organizationId;

    if (!targetOrgId) {
      throw new ForbiddenException('Institutional offboarding requires an active organization scope.');
    }

    if (
      dto.organizationId &&
      caller.role !== UserRole.SUPER_ADMIN &&
      dto.organizationId !== caller.organizationId
    ) {
      throw new ForbiddenException('Cross-organization offboarding is strictly prohibited.');
    }

    let revokedWorkspacesCount = 0;

    const runOffboard = async (manager?: any) => {
      const uRepo = manager ? manager.getRepository(User) : this.userRepo;
      const mRepo = manager ? manager.getRepository(InstitutionMembership) : this.membershipRepo;
      const pRepo = manager ? manager.getRepository(GroupProject) : this.projectRepo;
      const pmRepo = manager ? manager.getRepository(ProjectMember) : this.projectMemberRepo;

      const targetUser = await uRepo.findOne({ where: { id: dto.userId } });
      if (!targetUser) {
        throw new NotFoundException(`User ${dto.userId} not found.`);
      }
      if (targetUser.organizationId !== targetOrgId) {
        throw new ForbiddenException('Target user does not belong to your organization.');
      }

      targetUser.organizationId = null;
      targetUser.departmentId = null;
      if (targetUser.role !== UserRole.SUPER_ADMIN) {
        targetUser.role = UserRole.RESEARCHER;
      }
      targetUser.tokenVersion = (targetUser.tokenVersion || 1) + 1;
      await uRepo.save(targetUser);

      // Revoke any pending organization invites issued by the offboarded member
      const runner = manager ?? this.dataSource;
      if (runner && typeof runner.query === 'function') {
        await runner.query(
          `UPDATE public.organization_invites
           SET status = 'REVOKED'
           WHERE inviter_id = $1 AND status = 'PENDING'`,
          [dto.userId],
        );
      }

      if (mRepo) {
        const membership = await mRepo.findOne({
          where: { userId: dto.userId, organizationId: targetOrgId },
        });
        if (membership) {
          membership.status = InstitutionMembershipStatus.REVOKED;
          membership.revokedAt = new Date();
          await mRepo.save(membership);
        }
      }

      if (dto.revokeWorkspaces !== false && pmRepo && pRepo) {
        const orgUsers = await uRepo.find({
          where: { organizationId: targetOrgId },
          select: ['id'],
        });
        const orgOwnerIds = Array.from(new Set([...orgUsers.map((u: any) => u.id), caller.id]));
        const orgProjects = await pRepo.find({
          where: { ownerId: In(orgOwnerIds) },
          select: ['id'],
        });
        const orgProjectIds = orgProjects.map((p: any) => p.id);
        if (orgProjectIds.length > 0) {
          const delRes = await pmRepo.delete({
            userId: dto.userId,
            projectId: In(orgProjectIds),
          });
          revokedWorkspacesCount = delRes?.affected || 0;
        }
      }
    };

    if (this.dataSource?.isInitialized) {
      await this.dataSource.transaction(runOffboard);
    } else {
      await runOffboard();
    }

    await this.chatGateway?.disconnectUserSessions?.(dto.userId, 'institutional_offboarding');

    return {
      success: true,
      userId: dto.userId,
      organizationId: targetOrgId,
      revokedWorkspacesCount,
      sessionRevoked: true,
      reason: dto.reason?.trim() || 'Institutional offboarding',
      offboardedAt: new Date().toISOString(),
    };
  }
}
