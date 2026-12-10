import { SetMetadata } from '@nestjs/common';
import type { Permission } from '../authorization-policy.service';

export const PERMISSIONS_KEY = 'cambium_required_permissions';

/**
 * Declares canonical permissions evaluated by PolicyGuard via AuthorizationPolicyService.
 */
export const RequirePermission = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
