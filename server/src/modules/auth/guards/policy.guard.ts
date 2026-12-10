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

    const orgId =
      request.params?.organizationId ||
      request.body?.organizationId ||
      request.query?.organizationId ||
      user.organizationId ||
      null;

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
