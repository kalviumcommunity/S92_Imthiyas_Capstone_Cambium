import type { User } from '../../modules/users/entities/user.entity';

export interface PublicUserProjection {
  id: string | undefined;
  username: string | undefined;
  fullName: string | undefined;
  role: string | undefined;
  institution: string | null;
}

/**
 * Strips sensitive/private User columns (email, passwordHash, totpSecret,
 * tokenVersion, reset/session tokens, internal billing/audit metadata) before
 * returning embedded user relations from public or shared API responses.
 */
export function sanitizePublicUser(user?: Partial<User> | null): PublicUserProjection | null {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    institution: user.institution ?? null,
  };
}
