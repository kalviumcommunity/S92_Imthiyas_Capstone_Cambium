import {
  Injectable,
  ForbiddenException,
  UnauthorizedException,
  ServiceUnavailableException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserAccountStatus, UserRole } from '../users/entities/user.entity';
import {
  InstitutionMembership,
  InstitutionMembershipStatus,
} from '../institution/entities/institution-membership.entity';
import { GroupProject } from '../projects/entities/group-project.entity';
import { ProjectMember, ProjectMemberStatus } from '../projects/entities/project-member.entity';
import { isMembershipActive } from '../../common/authz/active-membership.util';
import type { AuthenticatedUser } from './guards/jwt-auth.guard';

export enum Permission {
  PROFILE_READ_SELF = 'profile.read_self',
  PROFILE_MANAGE_SELF = 'profile.manage_self',
  PROFILE_READ_DIRECTORY = 'profile.read_directory',

  OPPORTUNITY_READ = 'opportunity.read',
  OPPORTUNITY_SAVE = 'opportunity.save',
  OPPORTUNITY_MANAGE = 'opportunity.manage',

  WORKSPACE_CREATE = 'workspace.create',
  WORKSPACE_READ = 'workspace.read',
  WORKSPACE_MANAGE_MEMBERS = 'workspace.manage_members',
  WORKSPACE_DELETE = 'workspace.delete',

  DOCUMENT_UPLOAD = 'document.upload',
  DOCUMENT_READ = 'document.read',
  DOCUMENT_DELETE = 'document.delete',

  INSTITUTION_READ_OVERVIEW = 'institution.read_overview',
  INSTITUTION_MANAGE_DEPARTMENTS = 'institution.manage_departments',
  INSTITUTION_MANAGE_MEMBERS = 'institution.manage_members',
  INSTITUTION_MANAGE_FUNDING = 'institution.manage_funding',
  INSTITUTION_APPROVE_EXPENSE = 'institution.approve_expense',
  INSTITUTION_SUBMIT_PROPOSAL = 'institution.submit_proposal',
  INSTITUTION_REVIEW_PROPOSAL = 'institution.review_proposal',
  INSTITUTION_SUBMIT_COMPLIANCE = 'institution.submit_compliance',
  INSTITUTION_REVIEW_COMPLIANCE = 'institution.review_compliance',

  AI_QUERY = 'ai.query',
  AI_WORKSPACE_RAG = 'ai.workspace_rag',

  AUDIT_READ = 'audit.read',
  PLATFORM_OBSERVE = 'platform.observe',
  PLATFORM_INGEST = 'platform.ingest',
}

const COMMON_SCHOLAR_PERMISSIONS: Permission[] = [
  Permission.PROFILE_READ_SELF,
  Permission.PROFILE_MANAGE_SELF,
  Permission.OPPORTUNITY_READ,
  Permission.OPPORTUNITY_SAVE,
  Permission.WORKSPACE_CREATE,
  Permission.WORKSPACE_READ,
  Permission.WORKSPACE_MANAGE_MEMBERS,
  Permission.WORKSPACE_DELETE,
  Permission.DOCUMENT_UPLOAD,
  Permission.DOCUMENT_READ,
  Permission.DOCUMENT_DELETE,
  Permission.AI_QUERY,
  Permission.AI_WORKSPACE_RAG,
];

export const ROLE_PERMISSION_MAP: Record<UserRole, Set<Permission>> = {
  [UserRole.SUPER_ADMIN]: new Set<Permission>(Object.values(Permission)),
  [UserRole.UNIVERSITY_LEADERSHIP]: new Set<Permission>([
    ...COMMON_SCHOLAR_PERMISSIONS,
    Permission.PROFILE_READ_DIRECTORY,
    Permission.OPPORTUNITY_MANAGE,
    Permission.INSTITUTION_READ_OVERVIEW,
    Permission.INSTITUTION_MANAGE_DEPARTMENTS,
    Permission.INSTITUTION_MANAGE_MEMBERS,
    Permission.INSTITUTION_MANAGE_FUNDING,
    Permission.INSTITUTION_APPROVE_EXPENSE,
    Permission.INSTITUTION_SUBMIT_PROPOSAL,
    Permission.INSTITUTION_REVIEW_PROPOSAL,
    Permission.INSTITUTION_SUBMIT_COMPLIANCE,
    Permission.AUDIT_READ,
  ]),
  [UserRole.RD_DIRECTOR]: new Set<Permission>([
    ...COMMON_SCHOLAR_PERMISSIONS,
    Permission.OPPORTUNITY_MANAGE,
    Permission.INSTITUTION_READ_OVERVIEW,
    Permission.INSTITUTION_MANAGE_DEPARTMENTS,
    Permission.INSTITUTION_MANAGE_MEMBERS,
    Permission.INSTITUTION_MANAGE_FUNDING,
    Permission.INSTITUTION_APPROVE_EXPENSE,
    Permission.INSTITUTION_SUBMIT_PROPOSAL,
    Permission.INSTITUTION_REVIEW_PROPOSAL,
    Permission.INSTITUTION_SUBMIT_COMPLIANCE,
  ]),
  [UserRole.FINANCE_OFFICER]: new Set<Permission>([
    Permission.PROFILE_READ_SELF,
    Permission.PROFILE_MANAGE_SELF,
    Permission.OPPORTUNITY_READ,
    Permission.OPPORTUNITY_SAVE,
    Permission.WORKSPACE_READ,
    Permission.DOCUMENT_READ,
    Permission.AI_QUERY,
    Permission.INSTITUTION_READ_OVERVIEW,
    Permission.INSTITUTION_MANAGE_FUNDING,
    Permission.INSTITUTION_APPROVE_EXPENSE,
  ]),
  [UserRole.DEPARTMENT_HEAD]: new Set<Permission>([
    ...COMMON_SCHOLAR_PERMISSIONS,
    Permission.OPPORTUNITY_MANAGE,
    Permission.INSTITUTION_READ_OVERVIEW,
    Permission.INSTITUTION_SUBMIT_PROPOSAL,
    Permission.INSTITUTION_REVIEW_PROPOSAL,
    Permission.INSTITUTION_SUBMIT_COMPLIANCE,
  ]),
  [UserRole.COMPLIANCE_OFFICER]: new Set<Permission>([
    ...COMMON_SCHOLAR_PERMISSIONS,
    Permission.PROFILE_READ_DIRECTORY,
    Permission.INSTITUTION_READ_OVERVIEW,
    Permission.INSTITUTION_SUBMIT_COMPLIANCE,
    Permission.INSTITUTION_REVIEW_COMPLIANCE,
    Permission.AUDIT_READ,
  ]),
  [UserRole.PI]: new Set<Permission>([
    ...COMMON_SCHOLAR_PERMISSIONS,
    Permission.OPPORTUNITY_MANAGE,
    Permission.INSTITUTION_SUBMIT_PROPOSAL,
    Permission.INSTITUTION_SUBMIT_COMPLIANCE,
  ]),
  [UserRole.RESEARCHER]: new Set<Permission>([...COMMON_SCHOLAR_PERMISSIONS]),
  [UserRole.FELLOW]: new Set<Permission>([...COMMON_SCHOLAR_PERMISSIONS]),
  [UserRole.EXTERNAL_REVIEWER]: new Set<Permission>([
    Permission.PROFILE_READ_SELF,
    Permission.PROFILE_MANAGE_SELF,
    Permission.OPPORTUNITY_READ,
    Permission.OPPORTUNITY_SAVE,
    Permission.WORKSPACE_READ,
    Permission.DOCUMENT_READ,
    Permission.AI_QUERY,
    Permission.INSTITUTION_REVIEW_PROPOSAL,
  ]),
};

export const ALLOWED_INVITE_ROLES: ReadonlySet<UserRole> = new Set<UserRole>(
  Object.values(UserRole).filter((r) => r !== UserRole.SUPER_ADMIN),
);

export const INVITE_ROLE_CEILING: Record<UserRole, ReadonlySet<UserRole>> = {
  [UserRole.SUPER_ADMIN]: new Set<UserRole>([
    UserRole.UNIVERSITY_LEADERSHIP,
    UserRole.RD_DIRECTOR,
    UserRole.FINANCE_OFFICER,
    UserRole.COMPLIANCE_OFFICER,
    UserRole.DEPARTMENT_HEAD,
    UserRole.PI,
    UserRole.RESEARCHER,
    UserRole.FELLOW,
    UserRole.EXTERNAL_REVIEWER,
  ]),
  [UserRole.UNIVERSITY_LEADERSHIP]: new Set<UserRole>([
    UserRole.RD_DIRECTOR,
    UserRole.FINANCE_OFFICER,
    UserRole.COMPLIANCE_OFFICER,
    UserRole.DEPARTMENT_HEAD,
    UserRole.PI,
    UserRole.RESEARCHER,
    UserRole.FELLOW,
    UserRole.EXTERNAL_REVIEWER,
  ]),
  [UserRole.RD_DIRECTOR]: new Set<UserRole>([
    UserRole.DEPARTMENT_HEAD,
    UserRole.PI,
    UserRole.RESEARCHER,
    UserRole.FELLOW,
    UserRole.EXTERNAL_REVIEWER,
  ]),
  [UserRole.DEPARTMENT_HEAD]: new Set<UserRole>([
    UserRole.PI,
    UserRole.RESEARCHER,
    UserRole.FELLOW,
    UserRole.EXTERNAL_REVIEWER,
  ]),
  [UserRole.FINANCE_OFFICER]: new Set<UserRole>(),
  [UserRole.COMPLIANCE_OFFICER]: new Set<UserRole>(),
  [UserRole.PI]: new Set<UserRole>(),
  [UserRole.RESEARCHER]: new Set<UserRole>(),
  [UserRole.FELLOW]: new Set<UserRole>(),
  [UserRole.EXTERNAL_REVIEWER]: new Set<UserRole>(),
};

export function assertCanInviteRole(callerRole: string | undefined, targetRole: UserRole): void {
  const normalizedCaller = Object.values(UserRole).find(
    (r) => r.toLowerCase() === String(callerRole ?? '').trim().toLowerCase(),
  );
  if (!normalizedCaller) {
    throw new ForbiddenException('Access denied: Invalid caller role for organization invitation.');
  }
  const allowed = INVITE_ROLE_CEILING[normalizedCaller];
  if (!allowed || !allowed.has(targetRole)) {
    throw new ForbiddenException(
      `Access denied: Role '${normalizedCaller}' is not permitted to invite users as '${targetRole}'.`,
    );
  }
}

/**
 * Canonical centralized RBAC, institution membership, session lifecycle, and workspace policy service.
 */
@Injectable()
export class AuthorizationPolicyService {
  constructor(
    @Optional()
    @InjectRepository(User)
    private readonly userRepo?: Repository<User>,
    @Optional()
    @InjectRepository(InstitutionMembership)
    private readonly instMembershipRepo?: Repository<InstitutionMembership>,
    @Optional()
    @InjectRepository(GroupProject)
    private readonly projectRepo?: Repository<GroupProject>,
    @Optional()
    @InjectRepository(ProjectMember)
    private readonly projectMemberRepo?: Repository<ProjectMember>,
  ) {}

  /**
   * Checks live PostgreSQL account status (ACTIVE) and tokenVersion when repository DI is active.
   * Fails closed if the user row no longer exists or has been suspended/deactivated.
   * Also returns authoritative DB role/organizationId/departmentId for claim hydration (S1-SEC-10).
   */
  async verifyAndHydrateSessionState(
    userId: string,
    tokenVersion?: number,
  ): Promise<{ role?: UserRole; organizationId?: string | null; departmentId?: string | null } | null> {
    if (!this.userRepo || !userId) return null;

    let user: User | null = null;
    try {
      user = await this.userRepo.findOne({
        where: { id: userId },
        select: {
          id: true,
          status: true,
          tokenVersion: true,
          role: true,
          organizationId: true,
          departmentId: true,
        },
      });
    } catch {
      if (process.env.NODE_ENV === 'production') {
        throw new ServiceUnavailableException('Unable to verify active session state.');
      }
      // Resilient fallback during non-production mocked repositories
      return null;
    }

    if (!user) {
      throw new UnauthorizedException('Account no longer exists or access has been revoked.');
    }

    if (user.status && user.status !== UserAccountStatus.ACTIVE) {
      throw new UnauthorizedException(
        `Account access is ${user.status.toLowerCase()}. Contact institutional support.`,
      );
    }

    if (typeof user.tokenVersion === 'number') {
      if (typeof tokenVersion !== 'number' || tokenVersion !== user.tokenVersion) {
        throw new UnauthorizedException(
          'Session invalidated after security credential update. Please sign in again.',
        );
      }
    }

    return {
      role: user.role,
      organizationId: user.organizationId ?? null,
      departmentId: user.departmentId ?? null,
    };
  }

  /**
   * Checks live PostgreSQL account status (ACTIVE) and tokenVersion when repository DI is active.
   * Rejects deleted/suspended/deactivated accounts or stale JWTs invalidated by password rotation.
   */
  async verifyActiveSessionState(userId: string, tokenVersion?: number): Promise<void> {
    await this.verifyAndHydrateSessionState(userId, tokenVersion);
  }

  /**
   * Resolves all active roles a user holds globally and within an optional organization context.
   */
  async resolveEffectiveRoles(
    caller: AuthenticatedUser,
    organizationId?: string | null,
  ): Promise<UserRole[]> {
    const roles = new Set<UserRole>();
    const normalizeRole = (raw?: string | null): UserRole | null => {
      if (!raw) return null;
      const matched = Object.values(UserRole).find(
        (r) => r.toLowerCase() === String(raw).trim().toLowerCase(),
      );
      return matched || null;
    };

    const primaryRole = normalizeRole(caller?.role);
    // SuperAdmin is explicitly global platform administration.
    if (primaryRole === UserRole.SUPER_ADMIN) {
      roles.add(primaryRole);
    }

    let membershipResolved = false;
    let membershipStatus: InstitutionMembershipStatus | null = null;
    if (organizationId && caller?.id && this.instMembershipRepo) {
      try {
        const membership = await this.instMembershipRepo.findOne({
          where: {
            userId: caller.id,
            organizationId,
          },
        });
        if (membership) {
          membershipResolved = true;
          membershipStatus = membership.status;
          if (membership.status === InstitutionMembershipStatus.ACTIVE) {
            const scopedRole = normalizeRole(membership.role);
            if (scopedRole) {
              roles.add(scopedRole);
            }
          }
        }
      } catch {
        // Non-blocking fallback when mocked repo lacks institution_memberships
      }
    }

    if (primaryRole && primaryRole !== UserRole.SUPER_ADMIN) {
      const sameOrg = Boolean(
        organizationId && caller?.organizationId && caller.organizationId === organizationId,
      );
      const suppressedByInactiveMembership =
        membershipResolved && membershipStatus !== InstitutionMembershipStatus.ACTIVE;

      if (!suppressedByInactiveMembership && (!organizationId || sameOrg)) {
        roles.add(primaryRole);
      }
    }

    return Array.from(roles);
  }

  async hasPermission(
    caller: AuthenticatedUser | undefined,
    permission: Permission,
    organizationId?: string | null,
  ): Promise<boolean> {
    if (!caller?.id) return false;
    const roles = await this.resolveEffectiveRoles(caller, organizationId);
    for (const role of roles) {
      const set = ROLE_PERMISSION_MAP[role];
      if (set?.has(permission)) {
        return true;
      }
    }
    return false;
  }

  async assertPermission(
    caller: AuthenticatedUser | undefined,
    permission: Permission,
    organizationId?: string | null,
    contextLabel?: string,
  ): Promise<void> {
    const allowed = await this.hasPermission(caller, permission, organizationId);
    if (!allowed) {
      throw new ForbiddenException(
        `Access denied: Missing '${permission}' privilege${contextLabel ? ` for ${contextLabel}` : ''}.`,
      );
    }
  }

  /**
   * Enforces active workspace access: caller must be project owner OR hold ACCEPTED non-expired membership.
   */
  async assertWorkspaceAccess(
    caller: AuthenticatedUser,
    projectId: string,
    options: { requireLeadOrOwner?: boolean } = {},
  ): Promise<void> {
    if (!caller?.id) {
      throw new ForbiddenException('Authenticated identity required for workspace access.');
    }

    if (!this.projectRepo || !this.projectMemberRepo) {
      return;
    }

    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    if (!project) {
      throw new ForbiddenException('Workspace not found or access denied.');
    }

    if (project.ownerId === caller.id) {
      return;
    }

    if (options.requireLeadOrOwner) {
      const lead = await this.projectMemberRepo.findOne({
        where: { projectId, userId: caller.id, status: ProjectMemberStatus.ACCEPTED },
      });
      if (!lead || !isMembershipActive(lead) || lead.creditRole !== 'Lead PI') {
        throw new ForbiddenException('Only workspace Lead PI or Owner may perform this operation.');
      }
      return;
    }

    const membership = await this.projectMemberRepo.findOne({
      where: { projectId, userId: caller.id },
    });

    if (!membership || membership.status !== ProjectMemberStatus.ACCEPTED || !isMembershipActive(membership)) {
      throw new ForbiddenException(
        'Access denied: Active ACCEPTED workspace membership required.',
      );
    }

    if (membership.expiresAt && membership.expiresAt.getTime() < Date.now()) {
      throw new ForbiddenException('Workspace membership has expired.');
    }
  }

  /**
   * Unified resource-level authorization boundary check (Milestone 01).
   * Distinguishes authentication from resource ownership/membership/admin scope.
   */
  async assertResourceAccess(
    caller: AuthenticatedUser | undefined,
    resource: {
      type: 'user' | 'workspace' | 'document' | 'upload' | 'chat_room' | 'organization';
      ownerId?: string | null;
      organizationId?: string | null;
      workspaceId?: string | null;
      participants?: string[];
      allowAdminBypass?: boolean;
    },
  ): Promise<void> {
    if (!caller?.id) {
      throw new UnauthorizedException('Authentication required.');
    }
    if (resource.allowAdminBypass !== false && caller.role === UserRole.SUPER_ADMIN) {
      return;
    }
    if (resource.ownerId && resource.ownerId === caller.id) {
      return;
    }
    if (resource.type === 'chat_room' && Array.isArray(resource.participants)) {
      if (resource.participants.includes(caller.id)) {
        return;
      }
      throw new ForbiddenException('Access denied: Caller is not a participant in this conversation.');
    }
    if ((resource.type === 'workspace' || resource.type === 'document') && resource.workspaceId) {
      await this.assertWorkspaceAccess(caller, resource.workspaceId);
      return;
    }
    if (resource.type === 'organization' && resource.organizationId) {
      if (caller.organizationId && caller.organizationId === resource.organizationId) {
        return;
      }
      const roles = await this.resolveEffectiveRoles(caller, resource.organizationId);
      if (roles.length > 0) {
        return;
      }
    }
    throw new ForbiddenException(`Access denied for requested ${resource.type} resource.`);
  }
}
