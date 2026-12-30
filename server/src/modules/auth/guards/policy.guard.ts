import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import {
  AuthorizationPolicyService,
  Permission,
} from '../authorization-policy.service';

@Injectable()
export class PolicyGuard implements CanActivate {
  private readonly fallbackPolicy = new AuthorizationPolicyService();
  private readonly fallbackReflector = new Reflector();

  constructor(
    @Optional() private readonly reflector?: Reflector,
    @Optional() private readonly policyService?: AuthorizationPolicyService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const activeReflector = this.reflector ?? this.fallbackReflector;
    const activePolicy = this.policyService ?? this.fallbackPolicy;

    const requiredPermissions = activeReflector.getAllAndOverride<Permission[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    if (!user?.id) {
      throw new ForbiddenException('Access denied: Authenticated scholar context required.');
    }

    // Only accept explicit route param organizationId (or body.organizationId for SuperAdmin).
    // Never allow an untrusted ?organizationId= query parameter to spoof permission context.
    const rawParamOrgId = request.params?.organizationId;
    const rawBodyOrgId = user.role === 'SuperAdmin' ? request.body?.organizationId : undefined;
    const orgId =
      typeof rawParamOrgId === 'string' && rawParamOrgId.trim()
        ? rawParamOrgId.trim()
        : typeof rawBodyOrgId === 'string' && rawBodyOrgId.trim()
        ? rawBodyOrgId.trim()
        : typeof user.organizationId === 'string' && user.organizationId.trim()
        ? user.organizationId.trim()
        : null;

    for (const permission of requiredPermissions) {
      const ok = await activePolicy.hasPermission(user, permission, orgId);
      if (!ok) {
        throw new ForbiddenException(
          `Access denied: Institutional role '${user.role || 'Unassigned'}' lacks permission '${permission}'.`,
        );
      }
    }

    return true;
  }
}
