import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Req,
  UseGuards,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  Inject,
  Optional,
  ParseUUIDPipe,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import * as crypto from 'crypto';
import * as bcrypt from 'bcryptjs';
import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Request } from 'express';
import { JwtAuthGuard, AuthenticatedUser } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { Roles } from './decorators/roles.decorator';
import { CurrentUser } from './decorators/current-user.decorator';
import { EmailService } from '../email/email.service';
import { UserRole } from '../users/entities/user.entity';
import { assertCanInviteRole } from './authorization-policy.service';
import { getJwtSecret } from './jwt.config';

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const TOTP_ENC_PREFIX = 'enc:v1:';

function deriveTotpKey(): Buffer {
  const material = process.env.TOTP_ENCRYPTION_KEY?.trim() || getJwtSecret();
  return crypto.createHash('sha256').update(material, 'utf8').digest();
}

export function encryptTotpSecret(plaintext: string): string {
  if (!plaintext) return plaintext;
  if (plaintext.startsWith(TOTP_ENC_PREFIX)) return plaintext;
  const key = deriveTotpKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${TOTP_ENC_PREFIX}${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptTotpSecret(stored: string): string {
  if (!stored) return stored;
  if (!stored.startsWith(TOTP_ENC_PREFIX)) {
    // Backward-compatible read for legacy plaintext base32 secrets
    return stored;
  }
  const parts = stored.slice(TOTP_ENC_PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted TOTP secret payload.');
  }
  const [ivB64, tagB64, ctB64] = parts;
  const key = deriveTotpKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ctB64, 'base64url')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateBase32Secret(byteLength = 20): string {
  const bytes = crypto.randomBytes(byteLength);
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(secret: string): Buffer {
  const clean = secret.replace(/=+$/g, '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function computeTotpCode(base32Secret: string, epochSeconds = Math.floor(Date.now() / 1000), step = 30): string {
  const counter = Math.floor(epochSeconds / step);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);
  const key = decodeBase32(base32Secret);
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(base32Secret: string, code: string, epochSeconds = Math.floor(Date.now() / 1000)): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  // Allow ±1 30s time window for minor clock skew
  for (const drift of [-30, 0, 30]) {
    const expected = computeTotpCode(base32Secret, epochSeconds + drift);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(code))) {
      return true;
    }
  }
  return false;
}

export class VerifyTotpDto {
  @IsString()
  @Matches(/^\d{6}$/, { message: 'TOTP code must be a 6-digit number.' })
  code: string;
}

export class SetupTwoFactorDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  currentPassword?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Enter the current 6-digit code from your authenticator app.' })
  code?: string;
}

export class CreateOrgInviteDto {
  @IsEmail()
  @MaxLength(255)
  email: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  @IsIn(Object.values(UserRole))
  role?: string;
}

@ApiTags('Settings Security (2FA, Sessions & Org Invites)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller(['api/auth', 'api/v1/auth'])
export class SettingsSecurityController {
  private readonly pendingTotpSecrets = new Map<string, { encrypted: string; expiresAt: number }>();

  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  @Get('2fa/status')
  @ApiOperation({ summary: 'Check whether TOTP two-factor authentication is enabled for the caller' })
  async getTwoFactorStatus(@CurrentUser() user: AuthenticatedUser) {
    const rows = await this.dataSource.query(
      `SELECT totp_enabled, (totp_secret IS NOT NULL) AS has_secret FROM public.users WHERE id = $1 LIMIT 1`,
      [user.id],
    );
    return {
      success: true,
      enabled: Boolean(rows?.[0]?.totp_enabled),
      pendingSetup: Boolean(rows?.[0]?.has_secret && !rows?.[0]?.totp_enabled),
    };
  }

  @Post('2fa/setup')
  @ApiOperation({ summary: 'Generate a new RFC 6238 TOTP secret and otpauth:// enrollment URI (step-up required)' })
  async setupTwoFactor(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto?: SetupTwoFactorDto,
  ) {
    const rows = await this.dataSource.query(
      `SELECT password_hash, totp_secret, totp_enabled FROM public.users WHERE id = $1 LIMIT 1`,
      [user.id],
    );
    const account = rows?.[0];
    if (!account) {
      throw new UnauthorizedException('User account not found.');
    }

    // Step-up authentication:
    // 1. If 2FA is already enabled, require a valid current 6-digit TOTP code before replacing the secret.
    // 2. If password-based account has 2FA disabled, require currentPassword verification.
    // 3. OAuth-only accounts (no password_hash) with 2FA disabled may enroll initially on an authenticated session.
    if (account.totp_enabled) {
      if (!dto?.code || !account.totp_secret) {
        throw new UnauthorizedException(
          'Current 6-digit authenticator code is required to reconfigure two-factor authentication.',
        );
      }
      let existingSecret: string;
      try {
        existingSecret = decryptTotpSecret(account.totp_secret);
      } catch {
        throw new BadRequestException('Stored 2FA secret could not be verified.');
      }
      if (!verifyTotpCode(existingSecret, dto.code)) {
        throw new UnauthorizedException('Invalid current 6-digit authenticator code.');
      }
    } else if (account.password_hash) {
      if (!dto?.currentPassword) {
        throw new UnauthorizedException(
          'Current password is required to enroll two-factor authentication.',
        );
      }
      const passwordOk = await bcrypt.compare(dto.currentPassword, account.password_hash);
      if (!passwordOk) {
        throw new UnauthorizedException('Current password is incorrect.');
      }
    }

    const secret = generateBase32Secret(20);
    const encryptedSecret = encryptTotpSecret(secret);
    if (account.totp_enabled) {
      // Preserve existing active 2FA secret until the new factor is verified via POST /2fa/verify
      this.pendingTotpSecrets.set(user.id, {
        encrypted: encryptedSecret,
        expiresAt: Date.now() + 10 * 60 * 1000,
      });
    } else {
      await this.dataSource.query(
        `UPDATE public.users SET totp_secret = $2, totp_enabled = FALSE WHERE id = $1`,
        [user.id, encryptedSecret],
      );
    }
    const label = encodeURIComponent(`Cambium:${user.email}`);
    const otpauthUri = `otpauth://totp/${label}?secret=${secret}&issuer=Cambium&algorithm=SHA1&digits=6&period=30`;
    return {
      success: true,
      secret,
      otpauthUri,
    };
  }

  @Post('2fa/verify')
  @ApiOperation({ summary: 'Verify a 6-digit TOTP code and activate 2FA on the account' })
  async verifyTwoFactor(@Body() dto: VerifyTotpDto, @CurrentUser() user: AuthenticatedUser) {
    const pending = this.pendingTotpSecrets.get(user.id);
    if (pending && pending.expiresAt > Date.now()) {
      let pendingSecret: string;
      try {
        pendingSecret = decryptTotpSecret(pending.encrypted);
      } catch {
        this.pendingTotpSecrets.delete(user.id);
        throw new BadRequestException('Pending 2FA secret could not be verified. Please re-enroll 2FA.');
      }
      if (!verifyTotpCode(pendingSecret, dto.code)) {
        throw new BadRequestException('Invalid 6-digit authenticator code.');
      }
      await this.dataSource.query(
        `UPDATE public.users SET totp_secret = $2, totp_enabled = TRUE WHERE id = $1`,
        [user.id, pending.encrypted],
      );
      this.pendingTotpSecrets.delete(user.id);
      return { success: true, enabled: true };
    }
    if (pending) {
      this.pendingTotpSecrets.delete(user.id);
    }

    const rows = await this.dataSource.query(
      `SELECT totp_secret FROM public.users WHERE id = $1 LIMIT 1`,
      [user.id],
    );
    const storedSecret: string | undefined = rows?.[0]?.totp_secret;
    if (!storedSecret) {
      throw new BadRequestException('2FA setup has not been initiated. Call POST /2fa/setup first.');
    }
    let secret: string;
    try {
      secret = decryptTotpSecret(storedSecret);
    } catch {
      throw new BadRequestException('Stored 2FA secret could not be verified. Please re-enroll 2FA.');
    }
    if (!verifyTotpCode(secret, dto.code)) {
      throw new BadRequestException('Invalid 6-digit authenticator code.');
    }
    await this.dataSource.query(
      `UPDATE public.users SET totp_enabled = TRUE WHERE id = $1`,
      [user.id],
    );
    return { success: true, enabled: true };
  }

  @Post('2fa/disable')
  @ApiOperation({ summary: 'Disable TOTP 2FA after verifying a current 6-digit code' })
  async disableTwoFactor(@Body() dto: VerifyTotpDto, @CurrentUser() user: AuthenticatedUser) {
    const rows = await this.dataSource.query(
      `SELECT totp_secret, totp_enabled FROM public.users WHERE id = $1 LIMIT 1`,
      [user.id],
    );
    if (!rows?.[0]?.totp_enabled || !rows?.[0]?.totp_secret) {
      return { success: true, enabled: false };
    }
    let secret: string;
    try {
      secret = decryptTotpSecret(rows[0].totp_secret);
    } catch {
      throw new BadRequestException('Stored 2FA secret could not be decrypted.');
    }
    if (!verifyTotpCode(secret, dto.code)) {
      throw new BadRequestException('Invalid 6-digit authenticator code.');
    }
    await this.dataSource.query(
      `UPDATE public.users SET totp_secret = NULL, totp_enabled = FALSE WHERE id = $1`,
      [user.id],
    );
    return { success: true, enabled: false };
  }

  @Get('sessions')
  @ApiOperation({ summary: 'List active registered device sessions for the caller' })
  async listSessions(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    let rows = await this.dataSource.query(
      `SELECT id, device_label, ip_prefix, created_at, last_seen_at
       FROM public.user_sessions
       WHERE user_id = $1 AND revoked_at IS NULL
       ORDER BY last_seen_at DESC
       LIMIT 25`,
      [user.id],
    );

    if (!rows || rows.length === 0) {
      const ua = String(req.headers['user-agent'] || 'Web Browser').slice(0, 120);
      const rawIp = String(req.ip || req.socket?.remoteAddress || '');
      const ipPrefix = rawIp.includes('.') ? `${rawIp.split('.').slice(0, 3).join('.')}.*` : 'masked';
      const inserted = await this.dataSource.query(
        `INSERT INTO public.user_sessions (user_id, device_label, ip_prefix, user_agent, created_at, last_seen_at)
         VALUES ($1, $2, $3, $4, NOW(), NOW())
         RETURNING id, device_label, ip_prefix, created_at, last_seen_at`,
        [user.id, ua.includes('Chrome') ? 'Chrome Browser Session' : ua.includes('Firefox') ? 'Firefox Browser Session' : 'Current Browser Session', ipPrefix, ua],
      );
      rows = inserted;
    }

    return {
      success: true,
      count: rows.length,
      data: rows,
    };
  }

  @Delete('sessions/:sessionId')
  @ApiOperation({ summary: 'Revoke a single caller-owned device session' })
  async revokeSession(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const rows = await this.dataSource.query(
      `UPDATE public.user_sessions
       SET revoked_at = NOW()
       WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
       RETURNING id`,
      [sessionId, user.id],
    );
    if (!rows || rows.length === 0) {
      throw new NotFoundException('Active session not found.');
    }
    return { success: true, revokedSessionId: sessionId };
  }

  @Get('invites')
  @ApiOperation({ summary: 'List organization invitations issued by the caller' })
  async listInvites(@CurrentUser() user: AuthenticatedUser) {
    if (user.role !== UserRole.SUPER_ADMIN && !user.organizationId) {
      return { success: true, count: 0, data: [] };
    }
    const rows =
      user.role === UserRole.SUPER_ADMIN
        ? await this.dataSource.query(
            `SELECT id, organization_id, email, role, status, expires_at, created_at
             FROM public.organization_invites
             WHERE inviter_id = $1
             ORDER BY created_at DESC
             LIMIT 50`,
            [user.id],
          )
        : await this.dataSource.query(
            `SELECT id, organization_id, email, role, status, expires_at, created_at
             FROM public.organization_invites
             WHERE inviter_id = $1 AND organization_id = $2
             ORDER BY created_at DESC
             LIMIT 50`,
            [user.id, user.organizationId],
          );
    return { success: true, count: rows.length, data: rows };
  }

  @Post('invites')
  @UseGuards(RolesGuard)
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.UNIVERSITY_LEADERSHIP,
    UserRole.RD_DIRECTOR,
    UserRole.DEPARTMENT_HEAD,
  )
  @ApiOperation({ summary: 'Create a persistent organization invitation and send email when RESEND_API_KEY is configured' })
  async createInvite(@Body() dto: CreateOrgInviteDto, @CurrentUser() user: AuthenticatedUser) {
    const email = dto.email.trim().toLowerCase();
    const role = (dto.role || UserRole.RESEARCHER) as UserRole;

    if (!user.organizationId) {
      throw new ForbiddenException(
        'An active institutional organization context is required to create an invitation.',
      );
    }

    assertCanInviteRole(user.role, role);

    const rawToken = crypto.randomBytes(24).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const rows = await this.dataSource.query(
      `INSERT INTO public.organization_invites (
         organization_id, inviter_id, email, role, token_hash, status, expires_at, created_at
       )
       VALUES ($1, $2, $3, $4, $5, 'PENDING', NOW() + INTERVAL '7 days', NOW())
       RETURNING id, organization_id, email, role, status, expires_at, created_at`,
      [user.organizationId, user.id, email, role, tokenHash],
    );

    let emailDispatched = false;
    if (this.emailService && typeof this.emailService.sendMail === 'function') {
      try {
        const rawBase = (process.env.FRONTEND_URL || 'https://cambium-research.vercel.app').trim().replace(/\/$/, '');
        const baseUrl = /^https?:\/\//i.test(rawBase) ? rawBase : 'https://cambium-research.vercel.app';
        const inviteUrl = `${baseUrl}/sign-up?invite=${rawToken}`;
        const html = `
        <!DOCTYPE html>
        <html>
        <head><meta charset="utf-8" /></head>
        <body style="font-family: 'Inter', -apple-system, sans-serif; background-color: #FAF7F0; padding: 24px; margin: 0;">
          <table align="center" width="100%" style="max-width: 600px; background: #FFFFFF; border-radius: 12px; border: 1px solid #E5E1D8; padding: 28px;">
            <tr>
              <td>
                <div style="margin-bottom: 20px;">
                  <span style="font-size: 20px; font-weight: 700; color: #202920;">CAMBIUM</span>
                  <span style="background: #DCE6D7; color: #3E6248; font-size: 11px; padding: 2px 8px; border-radius: 9999px; font-weight: 600; margin-left: 8px;">INVITATION</span>
                </div>
                <h2 style="color: #202920; margin-top: 0; font-size: 20px;">Workspace invitation</h2>
                <p style="color: #555; font-size: 14px; line-height: 1.6;">
                  You have been invited to join a Cambium Research workspace as <strong>${escapeHtml(role)}</strong>. Accept your invitation below. This link expires in 7 days.
                </p>
                <div style="margin-top: 24px; text-align: center;">
                  <a href="${inviteUrl}" style="background: #3E6248; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">Accept invitation</a>
                </div>
                <div style="margin-top: 28px; border-top: 1px solid #E5E1D8; padding-top: 16px; color: #888; font-size: 11px; text-align: center;">
                  Cambium Research · If you were not expecting this invitation, you can safely ignore this email.
                </div>
              </td>
            </tr>
          </table>
        </body>
        </html>`;
        const mailRes = await this.emailService.sendMail(
          email,
          'Invitation to join Cambium Research workspace',
          html,
        );
        emailDispatched = Boolean(mailRes?.success && !mailRes?.isMockFallback);
      } catch {
        emailDispatched = false;
      }
    }

    return {
      success: true,
      emailDispatched,
      data: rows[0],
    };
  }
}
