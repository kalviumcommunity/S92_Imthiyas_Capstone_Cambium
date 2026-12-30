import { ForbiddenException } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';

const INSTITUTION_WIDE_ROLES = new Set<string>([
  UserRole.SUPER_ADMIN,
  UserRole.UNIVERSITY_LEADERSHIP,
  UserRole.RD_DIRECTOR,
  UserRole.FINANCE_OFFICER,
  UserRole.COMPLIANCE_OFFICER,
]);

export function isInstitutionWideRole(role?: string): boolean {
  return Boolean(role && INSTITUTION_WIDE_ROLES.has(role));
}

/**
 * Enforce multi-tenant organization and department boundary isolation.
 * Critical security rule: A user from Department A must NEVER access
 * confidential financial records, proposals, or compliance protocols
 * from Department B simply by changing an API resource ID.
 */
export function assertTenantRecordAccess(
  user: AuthenticatedUser,
  record: {
    organizationId?: string | null;
    departmentId?: string | null;
    ownerUserId?: string | null;
  },
  actionLabel = 'institutional resource',
): void {
  if (!user?.id) {
    throw new ForbiddenException('Authenticated institutional identity required.');
  }

  // Fail-closed organization isolation for all non-SuperAdmin actors
  if (user.role !== UserRole.SUPER_ADMIN) {
    if (!user.organizationId || !record.organizationId || user.organizationId !== record.organizationId) {
      throw new ForbiddenException(`Cross-organization access denied for ${actionLabel}.`);
    }
  }

  if (isInstitutionWideRole(user.role)) {
    return;
  }

  if (user.role === UserRole.DEPARTMENT_HEAD) {
    if (!user.departmentId || !record.departmentId || user.departmentId !== record.departmentId) {
      throw new ForbiddenException(
        `Cross-department access denied: ${actionLabel} belongs to another department.`,
      );
    }
    return;
  }

  // PI / Researcher / Fellow / ExternalReviewer: owner OR same department if un-owned? No — strict owner check for mutations/financials!
  if (record.ownerUserId && record.ownerUserId === user.id) {
    return;
  }

  throw new ForbiddenException(
    `Access denied: You are not authorized to access this ${actionLabel}.`,
  );
}

/**
 * Validates that optional cross-entity foreign keys (departmentId, projectId, proposalId)
 * supplied on create/write endpoints belong to the caller's institution and are accessible.
 * Fails closed whenever DataSource is unavailable or target ownership cannot be verified.
 */
export async function validateInstitutionLinkedFks(
  dataSource: { query: (sql: string, params?: any[]) => Promise<any> } | undefined,
  user: AuthenticatedUser,
  links: { departmentId?: string; projectId?: string; proposalId?: string },
): Promise<void> {
  if (user.role === UserRole.SUPER_ADMIN) return;
  if (!links.departmentId && !links.projectId && !links.proposalId) return;
  if (!dataSource) {
    throw new ForbiddenException('Unable to verify linked resource ownership.');
  }

  if (links.departmentId) {
    const deptRows = await dataSource.query(
      `SELECT organization_id FROM public.departments WHERE id = $1 LIMIT 1`,
      [links.departmentId],
    );
    const dept = deptRows?.[0];
    if (!dept || !user.organizationId || dept.organization_id !== user.organizationId) {
      throw new ForbiddenException('Access denied: department does not belong to your institution.');
    }
  }

  if (links.proposalId) {
    const propRows = await dataSource.query(
      `SELECT organization_id, lead_user_id FROM public.proposals WHERE id = $1 LIMIT 1`,
      [links.proposalId],
    );
    const prop = propRows?.[0];
    if (!prop) {
      throw new ForbiddenException('Access denied: linked proposal not found or unavailable.');
    }
    const isSameOrg = Boolean(
      user.organizationId && prop.organization_id && prop.organization_id === user.organizationId,
    );
    const isIndependentOwner = Boolean(!prop.organization_id && prop.lead_user_id === user.id);
    if (!isSameOrg && !isIndependentOwner) {
      throw new ForbiddenException('Access denied: proposal does not belong to your institution.');
    }
  }

  if (links.projectId) {
    const projRows = await dataSource.query(
      `SELECT p.id, p.owner_id, u.organization_id AS owner_org_id
       FROM public.group_projects p
       LEFT JOIN public.users u ON u.id = p.owner_id
       WHERE p.id = $1
       LIMIT 1`,
      [links.projectId],
    );
    const proj = projRows?.[0];
    if (!proj) {
      throw new ForbiddenException('Access denied: linked workspace not found or unavailable.');
    }
    let authorized = proj.owner_id === user.id;
    if (
      !authorized &&
      isInstitutionWideRole(user.role) &&
      user.organizationId &&
      proj.owner_org_id === user.organizationId
    ) {
      authorized = true;
    }
    if (!authorized) {
      const memberRows = await dataSource.query(
        `SELECT id FROM public.project_members
         WHERE project_id = $1
           AND user_id = $2
           AND status = 'ACCEPTED'
           AND revoked_at IS NULL
           AND (expires_at IS NULL OR expires_at > NOW())
         LIMIT 1`,
        [links.projectId, user.id],
      );
      authorized = Boolean(memberRows?.[0]);
    }
    if (!authorized) {
      throw new ForbiddenException('Access denied: you do not have access to the linked workspace.');
    }
  }
}
