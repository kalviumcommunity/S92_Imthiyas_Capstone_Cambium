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
  NotFoundException,
  Inject,
  Optional,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import * as crypto from 'crypto';
import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Request } from 'express';
import { JwtAuthGuard, AuthenticatedUser } from './guards/jwt-auth.guard';
import { CurrentUser } from './decorators/current-user.decorator';
import { EmailService } from '../email/email.service';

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

export class CreateOrgInviteDto {
  @IsEmail()
  @MaxLength(255)
  email: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  @IsIn([
    'Researcher',
    'Postdoctoral Fellow',
    'Senior Scientist',
    'Principal Investigator',
    'Lab Administrator',
    'PI',
  ])
  role?: string;
}

@ApiTags('Settings Security (2FA, Sessions & Org Invites)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller(['api/auth', 'api/v1/auth'])
export class SettingsSecurityController {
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
  @ApiOperation({ summary: 'Generate a new RFC 6238 TOTP secret and otpauth:// enrollment URI' })
  async setupTwoFactor(@CurrentUser() user: AuthenticatedUser) {
    const secret = generateBase32Secret(20);
    await this.dataSource.query(
      `UPDATE public.users SET totp_secret = $2, totp_enabled = FALSE WHERE id = $1`,
      [user.id, secret],
    );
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
    const rows = await this.dataSource.query(
      `SELECT totp_secret FROM public.users WHERE id = $1 LIMIT 1`,
      [user.id],
    );
    const secret: string | undefined = rows?.[0]?.totp_secret;
    if (!secret) {
      throw new BadRequestException('2FA setup has not been initiated. Call POST /2fa/setup first.');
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
    if (!verifyTotpCode(rows[0].totp_secret, dto.code)) {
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
    const rows = await this.dataSource.query(
      `SELECT id, email, role, status, expires_at, created_at
       FROM public.organization_invites
       WHERE inviter_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [user.id],
    );
    return { success: true, count: rows.length, data: rows };
  }

  @Post('invites')
  @ApiOperation({ summary: 'Create a persistent organization invitation and send email when RESEND_API_KEY is configured' })
  async createInvite(@Body() dto: CreateOrgInviteDto, @CurrentUser() user: AuthenticatedUser) {
    const email = dto.email.trim().toLowerCase();
    const role = dto.role || 'Researcher';
    const rawToken = crypto.randomBytes(24).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const rows = await this.dataSource.query(
      `INSERT INTO public.organization_invites (
         organization_id, inviter_id, email, role, token_hash, status, expires_at, created_at
       )
       VALUES ($1, $2, $3, $4, $5, 'PENDING', NOW() + INTERVAL '7 days', NOW())
       RETURNING id, email, role, status, expires_at, created_at`,
      [user.organizationId || null, user.id, email, role, tokenHash],
    );

    let emailDispatched = false;
    if (this.emailService && typeof (this.emailService as any).sendEmail === 'function') {
      try {
        const frontendUrl = process.env.FRONTEND_URL || 'https://cambium-research.vercel.app';
        await (this.emailService as any).sendEmail(
          email,
          'Invitation to join Cambium Research workspace',
          `<p>You have been invited as <strong>${role}</strong>. Sign up at <a href="${frontendUrl}/sign-up?invite=${rawToken}">${frontendUrl}/sign-up</a>.</p>`,
        );
        emailDispatched = Boolean(process.env.RESEND_API_KEY);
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
