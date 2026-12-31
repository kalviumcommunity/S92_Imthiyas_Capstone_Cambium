import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { UserRole } from '../../users/entities/user.entity';
import { StructuredLoggerService } from '../../../common/logging/structured-logger.service';

const PLACEHOLDER_PATTERN =
  /replace_with|change_this|your_live_|example|changeme|dev_secret|ci_test/i;

function sha256Hex(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

function timingSafeHexMatch(expectedHex: string, candidateHex: string): boolean {
  const a = expectedHex.trim().toLowerCase();
  const b = candidateHex.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(a) || !/^[a-f0-9]{64}$/.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

export function getAllowedCronKeyHashes(env: NodeJS.ProcessEnv = process.env): string[] {
  const hashes: string[] = [];

  const hashList = env.CRON_API_KEY_SHA256;
  if (hashList && hashList.trim()) {
    for (const part of hashList.split(',')) {
      const normalized = part.trim().toLowerCase();
      if (/^[a-f0-9]{64}$/.test(normalized)) {
        hashes.push(normalized);
      }
    }
  }

  const rawKey = env.CRON_API_KEY?.trim();
  if (rawKey && rawKey.length >= 32 && !PLACEHOLDER_PATTERN.test(rawKey)) {
    hashes.push(sha256Hex(rawKey));
  }

  return Array.from(new Set(hashes));
}

/**
 * Allows either:
 * 1. A scoped, rotatable machine credential via `X-Cambium-Cron-Key` header
 *    (verified constant-time via SHA-256 against `CRON_API_KEY_SHA256` or `CRON_API_KEY`), OR
 * 2. An authenticated `SuperAdmin` JWT (via `JwtAuthGuard`).
 *
 * Fails closed on missing, invalid, short, or placeholder credentials. Never logs secrets.
 */
@Injectable()
export class CronOrAdminGuard implements CanActivate {
  constructor(
    private readonly jwtAuthGuard: JwtAuthGuard,
    @Optional() private readonly structuredLogger?: StructuredLoggerService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const rawHeader = req?.headers?.['x-cambium-cron-key'];
    const presentedKey = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

    if (typeof presentedKey === 'string' && presentedKey.length > 0) {
      const allowedHashes = getAllowedCronKeyHashes(process.env);
      if (allowedHashes.length === 0) {
        this.structuredLogger?.emit({
          severity: 'WARN',
          operation: 'cron.auth',
          requestId: req?.requestId,
          errorCategory: 'CRON_KEY_UNCONFIGURED',
          message: 'Cron header presented but no valid CRON_API_KEY/CRON_API_KEY_SHA256 is configured.',
        });
        throw new UnauthorizedException('Invalid or unconfigured cron machine credential.');
      }

      const presentedHash = sha256Hex(presentedKey.trim());
      let matched = false;
      for (const expected of allowedHashes) {
        if (timingSafeHexMatch(expected, presentedHash)) {
          matched = true;
        }
      }

      if (!matched) {
        this.structuredLogger?.emit({
          severity: 'WARN',
          operation: 'cron.auth',
          requestId: req?.requestId,
          errorCategory: 'CRON_KEY_INVALID',
          message: 'Rejected invalid X-Cambium-Cron-Key credential.',
        });
        throw new UnauthorizedException('Invalid or unconfigured cron machine credential.');
      }

      req.authType = 'cron_machine_key';
      req.principal = 'cron:archive-expired';
      this.structuredLogger?.emit({
        severity: 'INFO',
        operation: 'cron.auth',
        requestId: req?.requestId,
        message: 'Authenticated scheduled job via X-Cambium-Cron-Key.',
      });
      return true;
    }

    if (!this.jwtAuthGuard) {
      throw new UnauthorizedException('Authentication guard unavailable.');
    }

    // Fallback: require authenticated SuperAdmin JWT (never ordinary user access).
    const authed = await this.jwtAuthGuard.canActivate(context);
    if (!authed) {
      throw new UnauthorizedException('Authentication required.');
    }
    const user = req?.user;
    if (!user || user.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('SuperAdmin role or valid cron machine key required.');
    }
    return true;
  }
}
