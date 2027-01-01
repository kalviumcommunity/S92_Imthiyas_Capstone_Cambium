import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ServiceUnavailableException,
  UnauthorizedException,
  Inject,
  Optional,
} from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { DataSource } from 'typeorm';
import { RedisService } from '../../../common/redis/redis.service';
import { extractAccessTokenFromHeaders, getJwtSecret } from '../jwt.config';
import { AuthorizationPolicyService } from '../authorization-policy.service';

export interface AuthenticatedUser {
  id: string;
  email?: string;
  username?: string;
  role?: string;
  organizationId?: string | null;
  departmentId?: string | null;
  tokenVersion?: number;
  subscriptionTier?: string;
  sid?: string;
  jti?: string;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Optional() private readonly redisService?: RedisService,
    @Optional() private readonly policyService?: AuthorizationPolicyService,
    @Optional() @Inject(DataSource) private readonly dataSource?: DataSource,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = extractAccessTokenFromHeaders(request.headers || {}, request.cookies);

    if (!token) {
      throw new UnauthorizedException('Authentication required: no valid access token provided');
    }

    const secret = getJwtSecret();

    try {
      const decoded = jwt.verify(token, secret, {
        algorithms: ['HS256'],
      }) as AuthenticatedUser & { type?: string };
      if (decoded.type !== 'access') {
        throw new UnauthorizedException('Invalid token type: access token required');
      }

      // Zero-Trust validation: check Redis jti blacklist
      if (decoded.jti && this.redisService) {
        const isRevoked = await this.redisService.isBlacklisted(decoded.jti);
        if (isRevoked) {
          throw new UnauthorizedException('Authentication token has been revoked');
        }
      }

      // Immediate single-device session revocation check via sid claim (CAN-07)
      if (decoded.sid && decoded.id && this.dataSource?.isInitialized) {
        const sessionRows = await this.dataSource.query(
          `SELECT revoked_at FROM public.user_sessions WHERE id = $1 AND user_id = $2 LIMIT 1`,
          [decoded.sid, decoded.id],
        );
        if (!sessionRows?.[0] || sessionRows[0].revoked_at) {
          throw new UnauthorizedException('This device session has been revoked. Please sign in again.');
        }
      }

      // Live account status, tokenVersion check & DB claim hydration (S1-SEC-10)
      if (this.policyService && decoded.id) {
        if (typeof (this.policyService as any).verifyAndHydrateSessionState === 'function') {
          const hydrated = await this.policyService.verifyAndHydrateSessionState(
            decoded.id,
            decoded.tokenVersion,
          );
          if (hydrated) {
            if (hydrated.role) decoded.role = hydrated.role;
            if (hydrated.organizationId !== undefined) decoded.organizationId = hydrated.organizationId;
            if (hydrated.departmentId !== undefined) decoded.departmentId = hydrated.departmentId;
          }
        } else {
          await this.policyService.verifyActiveSessionState(decoded.id, decoded.tokenVersion);
        }
      }

      request.user = decoded;
      return true;
    } catch (err: any) {
      if (
        err instanceof UnauthorizedException ||
        err instanceof ServiceUnavailableException
      ) {
        throw err;
      }
      throw new UnauthorizedException('Invalid or expired authentication token');
    }
  }
}
