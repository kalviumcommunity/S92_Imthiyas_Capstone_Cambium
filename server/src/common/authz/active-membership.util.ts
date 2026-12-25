import { FindOptionsWhere, IsNull, MoreThan } from 'typeorm';
import {
  ProjectMember,
  ProjectMemberStatus,
} from '../../modules/projects/entities/project-member.entity';

const SAFE_SQL_ALIAS_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export interface ActiveMembershipCandidate {
  status?: string | null;
  revokedAt?: Date | string | null;
  expiresAt?: Date | string | null;
}

/**
 * In-memory active membership check enforcing:
 *   status === 'ACCEPTED'
 *   revokedAt is null/undefined
 *   expiresAt is null/undefined OR strictly in the future
 */
export function isMembershipActive(
  member?: ActiveMembershipCandidate | null,
  nowMs: number = Date.now(),
): boolean {
  if (!member) return false;
  if (member.status !== ProjectMemberStatus.ACCEPTED) return false;
  if (member.revokedAt !== null && member.revokedAt !== undefined) return false;
  if (member.expiresAt !== null && member.expiresAt !== undefined) {
    const expiryMs =
      member.expiresAt instanceof Date
        ? member.expiresAt.getTime()
        : new Date(member.expiresAt).getTime();
    if (!Number.isFinite(expiryMs) || expiryMs <= nowMs) {
      return false;
    }
  }
  return true;
}

/**
 * TypeORM `where` array (OR branches) enforcing active membership:
 *   status = 'ACCEPTED' AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW())
 */
export function activeMembershipWhere(
  extra: FindOptionsWhere<ProjectMember> = {},
  now: Date = new Date(),
): FindOptionsWhere<ProjectMember>[] {
  return [
    {
      ...extra,
      status: ProjectMemberStatus.ACCEPTED,
      revokedAt: IsNull(),
      expiresAt: IsNull(),
    },
    {
      ...extra,
      status: ProjectMemberStatus.ACCEPTED,
      revokedAt: IsNull(),
      expiresAt: MoreThan(now),
    },
  ];
}

/**
 * Parameter-safe SQL predicate enforcing active membership on `project_members` alias.
 */
export function activeMembershipSql(alias = 'pm'): string {
  if (!SAFE_SQL_ALIAS_REGEX.test(alias)) {
    throw new Error(`Invalid SQL table alias for activeMembershipSql: ${alias}`);
  }
  return `(${alias}.status = 'ACCEPTED' AND ${alias}.revoked_at IS NULL AND (${alias}.expires_at IS NULL OR ${alias}.expires_at > NOW()))`;
}
