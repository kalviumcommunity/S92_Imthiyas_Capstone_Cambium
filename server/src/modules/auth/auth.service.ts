import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  NotFoundException,
  ServiceUnavailableException,
  Logger,
  Optional,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { User, UserAccountStatus, UserRole } from '../users/entities/user.entity';
import { ResearchInterest } from '../users/entities/research-interest.entity';
import { AuthVerificationOtp, OtpPurpose } from './entities/auth-verification-otp.entity';
import {
  RegisterDto,
  LoginDto,
  OrcidLoginDto,
  ChangePasswordDto,
  ForgotPasswordDto,
  VerifyOtpDto,
  ResetPasswordDto,
  GithubLoginDto,
} from './dto/auth.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { RedisService } from '../../common/redis/redis.service';
import { EmailService } from '../email/email.service';
import { getJwtSecret, getJwtRefreshSecret } from './jwt.config';
import { decryptTotpSecret, verifyTotpCode } from './settings-security.controller';
import {
  ALLOWED_INVITE_ROLES,
  assertCanInviteRole,
} from './authorization-policy.service';

export interface AuthRequestMeta {
  userAgent?: string;
  ip?: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessJti: string;
  refreshJti: string;
}

export interface JwtTokenPayload {
  id: string;
  email?: string;
  username?: string;
  role?: string;
  organizationId?: string | null;
  departmentId?: string | null;
  tokenVersion?: number;
  sid?: string;
  jti: string;
  type: 'access' | 'refresh';
  iat?: number;
  exp?: number;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly jwtSecret = getJwtSecret();
  private readonly jwtRefreshSecret = getJwtRefreshSecret();
  private readonly googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID || 'dummy-client-id');

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(ResearchInterest)
    private readonly interestRepo: Repository<ResearchInterest>,
    private readonly redisService: RedisService,
    @Optional()
    @InjectRepository(AuthVerificationOtp)
    private readonly otpRepo?: Repository<AuthVerificationOtp>,
    @Optional()
    private readonly emailService?: EmailService,
    @Optional()
    @Inject(DataSource)
    private readonly dataSource?: DataSource,
  ) {}

  private buildAuthUserPayload(user: User, fallbackPhoto?: string) {
    const resolvedPhoto = user.avatarUrl || fallbackPhoto || undefined;
    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      name: user.fullName,
      email: user.email,
      role: user.role || UserRole.RESEARCHER,
      institution: user.institution,
      organizationId: user.organizationId || null,
      departmentId: user.departmentId || null,
      avatarUrl: user.avatarUrl || fallbackPhoto || null,
      photo: resolvedPhoto,
      orcid: user.orcidId || undefined,
      orcidId: user.orcidId || null,
      headline: user.headline || null,
      bio: user.bio || null,
      city: user.city || null,
      country: user.country || null,
      position: user.position || null,
      academicLevel: user.academicLevel || null,
      researchLab: user.researchLab || null,
      startYear: user.startYear || null,
      graduation: user.graduation || null,
      researchDescription: user.researchDescription || null,
      researchGoals: Array.isArray(user.researchGoals) ? user.researchGoals : [],
      skills: Array.isArray(user.skills) ? user.skills : [],
      links: user.links && typeof user.links === 'object' ? user.links : {},
      researchInterests: user.researchInterests ? user.researchInterests.map((i) => i.name) : [],
      createdAt: user.createdAt,
    };
  }

  private async clearLoginLockouts(email?: string | null, username?: string | null): Promise<void> {
    if (typeof (this.redisService as any)?.resetFailedLogins !== 'function') return;
    const keys = new Set<string>();
    if (email && email.trim()) keys.add(email.trim().toLowerCase());
    if (username && username.trim()) keys.add(username.trim().toLowerCase());
    for (const key of keys) {
      try {
        await this.redisService.resetFailedLogins(key);
      } catch {
        // Non-blocking lockout cleanup
      }
    }
  }

  private deriveDeviceLabel(userAgent?: string): string {
    const ua = String(userAgent || '').toLowerCase();
    if (ua.includes('edg/')) return 'Edge Browser Session';
    if (ua.includes('chrome/')) return 'Chrome Browser Session';
    if (ua.includes('firefox/')) return 'Firefox Browser Session';
    if (ua.includes('safari/')) return 'Safari Browser Session';
    return 'Web Browser Session';
  }

  private maskIpPrefix(rawIp?: string): string {
    const clean = String(rawIp || '').trim();
    if (clean.includes('.')) {
      const parts = clean.split('.');
      if (parts.length >= 3) return `${parts.slice(0, 3).join('.')}.*`;
    }
    return 'masked';
  }

  private async createUserSession(userId: string, meta?: AuthRequestMeta): Promise<string | undefined> {
    if (!this.dataSource?.isInitialized) return undefined;
    try {
      const rows = await this.dataSource.query(
        `INSERT INTO public.user_sessions (user_id, device_label, ip_prefix, user_agent, created_at, last_seen_at)
         VALUES ($1, $2, $3, $4, NOW(), NOW())
         RETURNING id`,
        [
          userId,
          this.deriveDeviceLabel(meta?.userAgent),
          this.maskIpPrefix(meta?.ip),
          String(meta?.userAgent || '').slice(0, 500) || null,
        ],
      );
      return rows?.[0]?.id;
    } catch (err: any) {
      this.logger.warn(`Failed to record user_sessions row: ${err?.message}`);
      return undefined;
    }
  }

  private async revokeAllDbSessions(userId: string): Promise<void> {
    if (!this.dataSource?.isInitialized) return;
    await this.dataSource
      .query(`UPDATE public.user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, [userId])
      .catch(() => {});
  }

  async register(dto: RegisterDto, meta?: AuthRequestMeta) {
    const existing = await this.userRepo
      .createQueryBuilder('user')
      .where('LOWER(user.username) = LOWER(:username)', { username: dto.username })
      .orWhere('LOWER(user.email) = LOWER(:email)', { email: dto.email })
      .getOne();

    if (existing) {
      throw new BadRequestException(
        'Registration unavailable with the provided account details',
      );
    }

    // Validate optional organization invite token BEFORE creating the user account
    let pendingInvite: {
      id: string;
      organization_id: string | null;
      inviter_id?: string | null;
      role: string;
      email: string;
    } | null = null;
    if (dto.inviteToken && this.dataSource?.isInitialized) {
      const tokenHash = createHash('sha256').update(dto.inviteToken.trim()).digest('hex');
      const rows = await this.dataSource.query(
        `SELECT id, organization_id, inviter_id, role, email
         FROM public.organization_invites
         WHERE token_hash = $1 AND status = 'PENDING' AND expires_at > NOW()
         LIMIT 1`,
        [tokenHash],
      );
      if (!rows?.[0]) {
        throw new BadRequestException('Invitation token is invalid or expired.');
      }
      if (!rows[0].organization_id) {
        throw new BadRequestException('Invitation token is missing an institutional organization.');
      }
      if (String(rows[0].email).toLowerCase() !== dto.email.trim().toLowerCase()) {
        throw new BadRequestException('Invitation token does not match the provided email address.');
      }
      if (!ALLOWED_INVITE_ROLES.has(rows[0].role as UserRole)) {
        throw new BadRequestException('Invitation token specifies a role that cannot be redeemed.');
      }

      // Re-verify the inviter is still ACTIVE, belongs to the invite org (unless SuperAdmin),
      // and still holds sufficient authority under INVITE_ROLE_CEILING.
      if (rows[0].inviter_id) {
        const inviterRows = await this.dataSource.query(
          `SELECT role, status, organization_id FROM public.users WHERE id = $1 LIMIT 1`,
          [rows[0].inviter_id],
        );
        const inviter = inviterRows?.[0];
        if (!inviter) {
          throw new BadRequestException('Invitation is no longer valid because the inviter account no longer exists.');
        }
        if (inviter.status && inviter.status !== UserAccountStatus.ACTIVE) {
          throw new BadRequestException('Invitation is no longer valid because the inviter account is inactive.');
        }
        if (
          inviter.role !== UserRole.SUPER_ADMIN &&
          inviter.organization_id !== rows[0].organization_id
        ) {
          throw new BadRequestException('Invitation is no longer valid because the inviter left this organization.');
        }
        try {
          assertCanInviteRole(inviter.role, rows[0].role as UserRole);
        } catch {
          throw new BadRequestException('Invitation is no longer valid because the inviter no longer holds authority for this role.');
        }
      }

      pendingInvite = rows[0];
    }

    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(dto.password, salt);

    const interests = await this.resolveInterests(dto.researchInterests);

    const sanitizedFullName = (dto.fullName || dto.username || 'Scholar').trim().slice(0, 100);

    let saved: User;
    if (pendingInvite && this.dataSource?.isInitialized) {
      const executeWithInvite = async (
        query: (sql: string, params?: any[]) => Promise<any>,
        saveUser: (entity: User) => Promise<User>,
        createUser: (data: Partial<User>) => User,
      ) => {
        const redeemedRows = await query(
          `UPDATE public.organization_invites
           SET status = 'ACCEPTED'
           WHERE id = $1 AND status = 'PENDING' AND expires_at > NOW()
           RETURNING id, organization_id, role`,
          [pendingInvite!.id],
        );
        if (!redeemedRows?.[0]) {
          throw new BadRequestException('Invitation token has already been used or expired.');
        }

        const effectiveOrgId = redeemedRows[0].organization_id || pendingInvite!.organization_id;
        if (!effectiveOrgId) {
          throw new BadRequestException('Invitation token is missing an institutional organization.');
        }
        const rawInviteRole = redeemedRows[0].role || pendingInvite!.role;
        if (!rawInviteRole || !ALLOWED_INVITE_ROLES.has(rawInviteRole as UserRole)) {
          throw new BadRequestException('Invitation token specifies a role that cannot be redeemed.');
        }
        const effectiveRole = rawInviteRole as UserRole;

        const userEntity = createUser({
          username: dto.username.toLowerCase().slice(0, 50),
          fullName: sanitizedFullName,
          email: dto.email.toLowerCase().slice(0, 255),
          passwordHash,
          institution: dto.institution,
          role: effectiveRole,
          organizationId: effectiveOrgId,
          researchInterests: interests,
        });

        let savedUser: User;
        try {
          savedUser = await saveUser(userEntity);
        } catch (err: any) {
          if (err?.code === '23505') {
            throw new BadRequestException('Registration unavailable with the provided account details');
          }
          this.logger.error(`Registration save failed: ${err?.message || err}`);
          throw err;
        }

        // Ensure invited role is backed by an ACTIVE institution_memberships row in the same transaction
        await query(
          `INSERT INTO public.institution_memberships (user_id, organization_id, role, status, created_at, updated_at)
           VALUES ($1, $2, $3, 'ACTIVE', NOW(), NOW())
           ON CONFLICT (user_id, organization_id)
           DO UPDATE SET role = EXCLUDED.role, status = 'ACTIVE', updated_at = NOW()`,
          [savedUser.id, effectiveOrgId, effectiveRole],
        );

        return savedUser;
      };

      if (typeof (this.dataSource as any).transaction === 'function') {
        saved = await this.dataSource.transaction(async (manager) =>
          executeWithInvite(
            (sql, params) => manager.query(sql, params),
            (entity) => manager.save(User, entity),
            (data) => manager.create(User, data),
          ),
        );
      } else {
        saved = await executeWithInvite(
          (sql, params) => this.dataSource!.query(sql, params),
          (entity) => this.userRepo.save(entity),
          (data) => this.userRepo.create(data),
        );
      }
    } else {
      const user = this.userRepo.create({
        username: dto.username.toLowerCase().slice(0, 50),
        fullName: sanitizedFullName,
        email: dto.email.toLowerCase().slice(0, 255),
        passwordHash,
        institution: dto.institution,
        researchInterests: interests,
      });

      try {
        saved = await this.userRepo.save(user);
      } catch (err: any) {
        if (err?.code === '23505') {
          throw new BadRequestException('Registration unavailable with the provided account details');
        }
        this.logger.error(`Registration save failed: ${err?.message || err}`);
        throw err;
      }
    }

    const sessionId = await this.createUserSession(saved.id, meta);
    const tokens = this.generateTokenPair(
      saved.id,
      saved.email,
      saved.username,
      saved.role,
      saved.organizationId,
      saved.departmentId,
      saved.tokenVersion ?? 1,
      sessionId,
    );

    return {
      success: true,
      message: 'User registered successfully!',
      token: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: this.buildAuthUserPayload(saved),
    };
  }

  async login(dto: LoginDto, meta?: AuthRequestMeta) {
    const identifier = (dto.username || dto.email)?.trim().toLowerCase();
    if (!identifier) {
      throw new BadRequestException('Please provide username or email');
    }

    // Non-destructive lockout check BEFORE password verification so valid sign-ins do not consume attempts
    try {
      if (typeof (this.redisService as any)?.isLoginLocked === 'function') {
        const currentLock = await this.redisService.isLoginLocked(identifier, 5);
        if (currentLock.locked) {
          throw new UnauthorizedException(
            'Too many failed login attempts. Wait 15 minutes, use Sign in with Google, or reset your password to unlock immediately.',
          );
        }
      }
    } catch (lockoutErr) {
      if (lockoutErr instanceof UnauthorizedException) throw lockoutErr;
    }

    const userSelect = {
      id: true,
      username: true,
      email: true,
      passwordHash: true,
      fullName: true,
      role: true,
      status: true,
      tokenVersion: true,
      institution: true,
      avatarUrl: true,
      orcidId: true,
      headline: true,
      bio: true,
      city: true,
      country: true,
      position: true,
      academicLevel: true,
      researchLab: true,
      startYear: true,
      graduation: true,
      researchDescription: true,
      researchGoals: true,
      skills: true,
      links: true,
      organizationId: true,
      departmentId: true,
      createdAt: true,
    } as const;

    let user: User | null = null;
    try {
      // Direct lookup with relations + explicit passwordHash selection (select: false on entity)
      user = await this.userRepo.findOne({
        where: [
          { username: identifier },
          { email: identifier },
        ],
        select: userSelect,
        relations: { researchInterests: true },
      });

      // Case-insensitive fallback if direct match not found
      if (!user) {
        const qb = this.userRepo.createQueryBuilder('u');
        if (typeof (qb as any).addSelect === 'function') {
          qb.addSelect('u.passwordHash');
        }
        user = await qb
          .leftJoinAndSelect('u.researchInterests', 'interest')
          .where('LOWER(u.username) = :identifier', { identifier })
          .orWhere('LOWER(u.email) = :identifier', { identifier })
          .getOne();
      }
    } catch {
      // Resilient fallback without joining relational tables
      user = await this.userRepo.findOne({
        where: [
          { username: identifier },
          { email: identifier },
        ],
        select: userSelect,
      });
    }

    const handleFailedAttempt = async (): Promise<never> => {
      let remaining = 4;
      let locked = false;
      try {
        if (typeof (this.redisService as any)?.recordFailedLogin === 'function') {
          const recorded = await this.redisService.recordFailedLogin(identifier, 5, 900);
          remaining = recorded.remaining;
          locked = recorded.locked;
        }
      } catch {
        // Fallback count when Redis is unavailable
      }
      if (locked || remaining <= 0) {
        throw new UnauthorizedException(
          'Too many failed login attempts. Wait 15 minutes, use Sign in with Google, or reset your password to unlock immediately.',
        );
      }
      throw new UnauthorizedException(`Invalid credentials. ${remaining} attempts remaining.`);
    };

    if (!user || !user.passwordHash) {
      return handleFailedAttempt();
    }

    const isMatch = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isMatch) {
      return handleFailedAttempt();
    }

    if (user.status && user.status !== UserAccountStatus.ACTIVE) {
      throw new UnauthorizedException(
        `Account access is ${user.status.toLowerCase()}. Please contact support.`,
      );
    }

    // Enforce RFC 6238 TOTP two-factor authentication when enabled on the account (fail closed)
    if (this.dataSource?.isInitialized) {
      let totpRows: any[];
      try {
        totpRows = await this.dataSource.query(
          `SELECT totp_enabled, totp_secret FROM public.users WHERE id = $1 LIMIT 1`,
          [user.id],
        );
      } catch (err: any) {
        this.logger.error(`TOTP state lookup failed during login for ${user.id}: ${err?.message}`);
        throw new ServiceUnavailableException('Unable to verify two-factor authentication state.');
      }

      if (totpRows?.[0]?.totp_enabled && totpRows?.[0]?.totp_secret) {
        if (!dto.totpCode) {
          throw new UnauthorizedException({
            code: 'TOTP_REQUIRED',
            message: 'Two-factor authentication code is required.',
          });
        }
        let secret: string;
        try {
          secret = decryptTotpSecret(totpRows[0].totp_secret);
        } catch (err: any) {
          this.logger.error(`Failed to decrypt TOTP secret for ${user.id}: ${err?.message}`);
          throw new ServiceUnavailableException('Unable to verify two-factor authentication secret.');
        }
        if (!verifyTotpCode(secret, dto.totpCode)) {
          return handleFailedAttempt();
        }
      }
    }

    // Reset failed login attempts on valid authentication (email + username)
    await this.clearLoginLockouts(user.email, user.username);
    await this.clearLoginLockouts(identifier, null);

    const sessionId = await this.createUserSession(user.id, meta);
    const tokens = this.generateTokenPair(
      user.id,
      user.email,
      user.username,
      user.role,
      user.organizationId,
      user.departmentId,
      user.tokenVersion ?? 1,
      sessionId,
    );

    return {
      success: true,
      message: 'Login successful!',
      token: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: this.buildAuthUserPayload(user),
    };
  }

  async googleLogin(dtoOrToken: string | GoogleLoginDto, meta?: AuthRequestMeta) {
    let email: string = '';
    let fullName: string = '';
    let photoUrl: string | undefined = undefined;

    const token =
      typeof dtoOrToken === 'string'
        ? dtoOrToken
        : dtoOrToken.token || dtoOrToken.access_token || '';

    // 1. OAuth2 Bearer Access Token verified via authoritative Google userinfo endpoint
    if (token && token.split('.').length !== 3) {
      try {
        const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${token}` },
          signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
            ? AbortSignal.timeout(10000)
            : undefined,
        });
        if (userInfoRes.ok) {
          const gData = await userInfoRes.json();
          // Verify OAuth2 bearer access token audience matches GOOGLE_CLIENT_ID when configured
          // (prevents confused-deputy login with a token minted for another Google app).
          let audienceOk = true;
          const configuredClientId = process.env.GOOGLE_CLIENT_ID?.trim();
          if (configuredClientId) {
            const tokenInfoRes = await fetch(
              `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`,
              {
                signal:
                  typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
                    ? AbortSignal.timeout(10000)
                    : undefined,
              },
            ).catch(() => null);
            if (!tokenInfoRes || !tokenInfoRes.ok) {
              audienceOk = false;
            } else {
              const tInfo = await tokenInfoRes.json().catch(() => null);
              const aud = String(tInfo?.aud || tInfo?.issued_to || '').trim();
              const azp = String(tInfo?.azp || '').trim();
              audienceOk = aud === configuredClientId || azp === configuredClientId;
            }
          }
          if (audienceOk && gData?.email && gData?.email_verified === true) {
            email = String(gData.email).toLowerCase();
            fullName = gData.name || gData.given_name || '';
            photoUrl = gData.picture;
          }
        }
      } catch (err: any) {
        this.logger.warn(`Google userinfo verification failed: ${err?.message || err}`);
        // Fall through cleanly to rejection
      }
    }

    // 2. Cryptographically verified OIDC ID Token via Google OAuth2Client (no unsigned decode fallback)
    if (!email && token && token.split('.').length === 3 && process.env.GOOGLE_CLIENT_ID) {
      try {
        const ticket = await this.googleClient.verifyIdToken({
          idToken: token,
          audience: process.env.GOOGLE_CLIENT_ID,
        });
        const payload = ticket.getPayload();
        if (payload?.email && payload?.email_verified) {
          email = payload.email.toLowerCase();
          fullName = payload.name || '';
          photoUrl = payload.picture;
        }
      } catch {
        // Invalid/forged ID token rejected below
      }
    }

    if (!email) {
      throw new UnauthorizedException('Invalid or unverified Google identity token');
    }

    if (!fullName) {
      fullName = email.split('@')[0];
    }
    fullName = fullName.trim().slice(0, 100);

    let user: User | null = null;
    try {
      user = await this.userRepo
        .createQueryBuilder('u')
        .leftJoinAndSelect('u.researchInterests', 'interest')
        .where('LOWER(u.email) = :email', { email })
        .getOne();
    } catch {
      user = await this.userRepo
        .createQueryBuilder('u')
        .where('LOWER(u.email) = :email', { email })
        .getOne();
    }

    if (!user) {
      const salt = await bcrypt.genSalt(12);
      const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), salt);

      const rawBase = (
        fullName.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() ||
        email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase() ||
        'scholar'
      ).slice(0, 42);
      const username = rawBase.length >= 3 ? rawBase : `${rawBase}00`.slice(0, 3);
      let uniqueUsername = username;
      let count = 1;
      while (await this.userRepo.findOne({ where: { username: uniqueUsername } })) {
        uniqueUsername = `${username.slice(0, 42)}${count}`;
        count++;
      }

      try {
        const newUser = this.userRepo.create({
          username: uniqueUsername,
          email,
          fullName,
          passwordHash,
          institution: 'Independent Scholar',
          avatarUrl: photoUrl || null,
          role: UserRole.RESEARCHER,
          researchInterests: [],
        });
        user = await this.userRepo.save(newUser);
      } catch {
        const newUser = this.userRepo.create({
          username: uniqueUsername,
          email,
          fullName,
          passwordHash,
          institution: 'Independent Scholar',
          avatarUrl: photoUrl || null,
          role: UserRole.RESEARCHER,
        });
        user = await this.userRepo.save(newUser);
      }
    } else {
      let dirty = false;
      if (fullName && (user.fullName === 'Google User' || user.fullName === 'Verified Scholar' || !user.fullName)) {
        user.fullName = fullName;
        dirty = true;
      }
      if (photoUrl && /^https?:\/\//i.test(photoUrl) && !user.avatarUrl) {
        user.avatarUrl = photoUrl;
        dirty = true;
      }
      if (dirty) {
        await this.userRepo.save(user);
      }
    }

    if (user.status && user.status !== UserAccountStatus.ACTIVE) {
      throw new UnauthorizedException(
        `Account access is ${user.status.toLowerCase()}. Please contact your institutional administrator.`,
      );
    }

    const effectiveRole = user.role || UserRole.RESEARCHER;
    await this.clearLoginLockouts(user.email, user.username);
    const sessionId = await this.createUserSession(user.id, meta);
    const tokens = this.generateTokenPair(
      user.id,
      user.email,
      user.username,
      effectiveRole,
      user.organizationId,
      user.departmentId,
      user.tokenVersion ?? 1,
      sessionId,
    );

    return {
      success: true,
      message: 'Google login successful!',
      token: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: this.buildAuthUserPayload(user, photoUrl),
    };
  }

  /**
   * Verifies ORCID iD record via ORCID Public API v3.0 (when reachable), provisions or finds
   * the corresponding Cambium scholar profile, and issues a real rotating JWT pair.
   */
  async orcidLogin(dto: OrcidLoginDto, meta?: AuthRequestMeta) {
    const cleanOrcid = dto.orcid.trim().toUpperCase();
    if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(cleanOrcid)) {
      throw new BadRequestException('Invalid ORCID iD format. Expected XXXX-XXXX-XXXX-XXXX.');
    }

    const isProd = process.env.NODE_ENV === 'production';
    const allowDevBypass = !isProd && process.env.ALLOW_DEV_ORCID_BYPASS === 'true';
    const orcidClientId = process.env.ORCID_CLIENT_ID?.trim();
    const orcidClientSecret = process.env.ORCID_CLIENT_SECRET?.trim();

    let resolvedName = dto.fullName?.trim() || 'ORCID Research Scholar';
    const resolvedInstitution = dto.institution?.trim() || 'ORCID Verified Registry';

    if (orcidClientId && orcidClientSecret && dto.code) {
      const tokenRes = await fetch('https://orcid.org/oauth/token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: orcidClientId,
          client_secret: orcidClientSecret,
          grant_type: 'authorization_code',
          code: dto.code,
          ...(dto.redirectUri ? { redirect_uri: dto.redirectUri } : {}),
        }).toString(),
        signal: AbortSignal.timeout(10000),
      });
      if (!tokenRes.ok) {
        throw new UnauthorizedException('ORCID OAuth 2.0 authorization code exchange failed.');
      }
      const tokenData: any = await tokenRes.json();
      if (!tokenData?.access_token || String(tokenData?.orcid || '').toUpperCase() !== cleanOrcid) {
        throw new UnauthorizedException('ORCID OAuth 2.0 identity mismatch.');
      }
      if (tokenData.name) {
        resolvedName = String(tokenData.name).trim();
      }
    } else if (allowDevBypass) {
      try {
        const response = await fetch(`https://pub.orcid.org/v3.0/${cleanOrcid}/person`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(8000),
        });
        if (response.ok) {
          const data: any = await response.json();
          const given = data?.name?.['given-names']?.value;
          const family = data?.name?.['family-name']?.value;
          if (given || family) {
            resolvedName = [given, family].filter(Boolean).join(' ').trim();
          }
        }
      } catch {
        // Explicit dev bypass offline fallback when ORCID registry cannot be reached
      }
    } else {
      throw new UnauthorizedException(
        'ORCID OAuth 2.0 verification is required. Unverified ORCID iD sign-in is disabled.',
      );
    }

    const canonicalEmail = `${cleanOrcid.replace(/-/g, '').toLowerCase()}@orcid.cambium.scholar`;
    let user: User | null = null;
    try {
      user = await this.userRepo.findOne({
        where: { email: canonicalEmail },
        relations: { researchInterests: true },
      });
    } catch {
      user = await this.userRepo.findOne({ where: { email: canonicalEmail } });
    }

    if (!user) {
      const salt = await bcrypt.genSalt(12);
      const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), salt);
      const baseUsername = `orcid_${cleanOrcid.replace(/-/g, '').slice(-8).toLowerCase()}`;
      let uniqueUsername = baseUsername;
      let counter = 1;
      while (await this.userRepo.findOne({ where: { username: uniqueUsername } })) {
        uniqueUsername = `${baseUsername.slice(0, 38)}_${counter++}`;
      }

      let resolvedInterests: ResearchInterest[] = [];
      try {
        resolvedInterests = await this.resolveInterests(dto.researchInterests);
      } catch {
        resolvedInterests = [];
      }

      try {
        const newUser = this.userRepo.create({
          username: uniqueUsername,
          email: canonicalEmail,
          fullName: resolvedName,
          passwordHash,
          institution: resolvedInstitution,
          orcidId: cleanOrcid,
          role: UserRole.RESEARCHER,
          researchInterests: resolvedInterests,
        });
        user = await this.userRepo.save(newUser);
      } catch {
        const newUser = this.userRepo.create({
          username: uniqueUsername,
          email: canonicalEmail,
          fullName: resolvedName,
          passwordHash,
          institution: resolvedInstitution,
          orcidId: cleanOrcid,
          role: UserRole.RESEARCHER,
        });
        user = await this.userRepo.save(newUser);
      }
    } else {
      let dirty = false;
      if (resolvedName && resolvedName !== 'ORCID Research Scholar' && user.fullName !== resolvedName) {
        user.fullName = resolvedName;
        dirty = true;
      }
      if (!user.orcidId && cleanOrcid) {
        user.orcidId = cleanOrcid;
        dirty = true;
      }
      if (dirty) {
        await this.userRepo.save(user);
      }
    }

    if (user.status && user.status !== UserAccountStatus.ACTIVE) {
      throw new UnauthorizedException(
        `Account access is ${user.status.toLowerCase()}. Please contact your institutional administrator.`,
      );
    }

    const effectiveRole = user.role || UserRole.RESEARCHER;
    await this.clearLoginLockouts(user.email, user.username);
    const sessionId = await this.createUserSession(user.id, meta);
    const tokens = this.generateTokenPair(
      user.id,
      user.email,
      user.username,
      effectiveRole,
      user.organizationId,
      user.departmentId,
      user.tokenVersion ?? 1,
      sessionId,
    );

    return {
      success: true,
      message: 'ORCID iD session verified!',
      token: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        ...this.buildAuthUserPayload(user),
        orcid: user.orcidId || cleanOrcid,
      },
    };
  }

  /**
   * Refreshes access and refresh token pair using rotating token protocol
   * Invalidates previously used refresh token jti in Redis to prevent replay attacks
   */
  async refreshSession(refreshToken: string) {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }

    let decoded: JwtTokenPayload;
    try {
      decoded = jwt.verify(refreshToken, this.jwtRefreshSecret, {
        algorithms: ['HS256'],
      }) as JwtTokenPayload;
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (decoded.type !== 'refresh' || !decoded.jti) {
      throw new UnauthorizedException('Invalid token type for refresh session');
    }

    // Check per-device session revocation when sid is embedded in refresh token (fail closed)
    if (decoded.sid && this.dataSource?.isInitialized) {
      let sRows: any[];
      try {
        sRows = await this.dataSource.query(
          `SELECT revoked_at FROM public.user_sessions WHERE id = $1 AND user_id = $2 LIMIT 1`,
          [decoded.sid, decoded.id],
        );
      } catch (err: any) {
        this.logger.error(`Failed to verify user_sessions row for ${decoded.sid}: ${err?.message}`);
        throw new ServiceUnavailableException('Unable to verify device session status.');
      }
      if (!sRows?.[0] || sRows[0].revoked_at) {
        throw new UnauthorizedException('This device session has been revoked. Please sign in again.');
      }
      await this.dataSource.query(
        `UPDATE public.user_sessions SET last_seen_at = NOW() WHERE id = $1`,
        [decoded.sid],
      );
    }

    // Atomic check-and-mark revocation in Redis to prevent concurrent refresh replay races (CAN-07)
    const nowSec = Math.floor(Date.now() / 1000);
    const remainingTtl = decoded.exp ? Math.max(decoded.exp - nowSec, 60) : 7 * 24 * 3600;
    try {
      if (typeof (this.redisService as any)?.setIfNotExists === 'function') {
        const claimed = await this.redisService.setIfNotExists(
          `blacklist:jti:${decoded.jti}`,
          'revoked',
          remainingTtl,
        );
        if (!claimed) {
          throw new UnauthorizedException('Refresh token has been revoked or invalidated');
        }
      } else {
        const isRevoked = await this.redisService.isBlacklisted(decoded.jti);
        if (isRevoked) {
          throw new UnauthorizedException('Refresh token has been revoked or invalidated');
        }
        await this.redisService.blacklistJti(decoded.jti, remainingTtl);
      }
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new ServiceUnavailableException('Unable to verify refresh token revocation state.');
    }

    // Fetch user to confirm account active
    const user = await this.userRepo.findOne({
      where: { id: decoded.id },
      relations: { researchInterests: true },
    });

    if (!user) {
      throw new UnauthorizedException('User associated with session not found');
    }

    if (user.status && user.status !== UserAccountStatus.ACTIVE) {
      throw new UnauthorizedException(
        `Account access is ${user.status.toLowerCase()}. Please contact your institutional administrator.`,
      );
    }

    if (typeof user.tokenVersion === 'number') {
      if (typeof decoded.tokenVersion !== 'number' || decoded.tokenVersion !== user.tokenVersion) {
        throw new UnauthorizedException(
          'Refresh token invalidated after session revocation or security update. Please sign in again.',
        );
      }
    }

    // Issue brand new token pair preserving current tokenVersion and device session ID
    const newTokens = this.generateTokenPair(
      user.id,
      user.email,
      user.username,
      user.role,
      user.organizationId,
      user.departmentId,
      user.tokenVersion ?? 1,
      decoded.sid,
    );

    return {
      success: true,
      message: 'Session refreshed successfully with rotating token pair',
      token: newTokens.accessToken,
      refreshToken: newTokens.refreshToken,
      user: this.buildAuthUserPayload(user),
    };
  }

  /**
   * Logs out user by verifying token signatures and revoking jti/sid server-side.
   * Never trusts unsigned jwt.decode() payloads (prevents session-revocation DoS).
   */
  async logout(refreshToken?: string, accessToken?: string) {
    if (refreshToken) {
      try {
        const decoded = jwt.verify(refreshToken, this.jwtRefreshSecret, {
          algorithms: ['HS256'],
        }) as JwtTokenPayload;
        if (decoded?.type === 'refresh') {
          if (decoded.jti && decoded.exp) {
            const nowSec = Math.floor(Date.now() / 1000);
            const remainingTtl = Math.max(decoded.exp - nowSec, 60);
            await this.redisService.blacklistJti(decoded.jti, remainingTtl);
          }
          if (decoded.sid && decoded.id && this.dataSource?.isInitialized) {
            await this.dataSource
              .query(`UPDATE public.user_sessions SET revoked_at = NOW() WHERE id = $1 AND user_id = $2`, [
                decoded.sid,
                decoded.id,
              ])
              .catch(() => {});
          }
        }
      } catch {
        // Expired or invalid signature: ignore without revoking arbitrary sessions
      }
    }

    if (accessToken) {
      try {
        const decoded = jwt.verify(accessToken, this.jwtSecret, {
          algorithms: ['HS256'],
        }) as JwtTokenPayload;
        if (decoded?.type === 'access' && decoded.jti && decoded.exp) {
          const nowSec = Math.floor(Date.now() / 1000);
          const remainingTtl = Math.max(decoded.exp - nowSec, 60);
          await this.redisService.blacklistJti(decoded.jti, remainingTtl);
        }
      } catch {
        // Expired or invalid signature: ignore without revoking arbitrary JTIs
      }
    }

    return {
      success: true,
      message: 'Logged out successfully, security credentials invalidated',
    };
  }

  async getMe(userId: string) {
    let user: User | null = null;
    try {
      user = await this.userRepo.findOne({
        where: { id: userId },
        relations: { researchInterests: true },
      });
    } catch {
      user = await this.userRepo.findOne({
        where: { id: userId },
      });
    }

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const { passwordHash: _omitted, ...safeUser } = user as any;
    void _omitted;

    return {
      success: true,
      message: 'User authorization verified via Bearer JWT',
      user: {
        ...safeUser,
        name: safeUser.fullName,
        photo: safeUser.avatarUrl || undefined,
        avatarUrl: safeUser.avatarUrl || null,
        orcid: safeUser.orcidId || undefined,
        orcidId: safeUser.orcidId || null,
        researchGoals: Array.isArray(safeUser.researchGoals) ? safeUser.researchGoals : [],
        skills: Array.isArray(safeUser.skills) ? safeUser.skills : [],
        links: safeUser.links && typeof safeUser.links === 'object' ? safeUser.links : {},
        researchInterests: Array.isArray(safeUser.researchInterests)
          ? safeUser.researchInterests
              .map((i: any) => (typeof i === 'string' ? i : i?.name))
              .filter(Boolean)
          : [],
      },
    };
  }

  /**
   * Verifies current password for authenticated local users and updates the bcrypt hash.
   */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        passwordHash: true,
        tokenVersion: true,
        status: true,
      },
    });
    if (!user) {
      throw new NotFoundException('User account not found');
    }

    if (!user.passwordHash) {
      throw new BadRequestException(
        'This account authenticates via external SSO or OAuth without a local password.',
      );
    }

    const currentMatches = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!currentMatches) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'New password must be different from your current password.',
      );
    }

    const salt = await bcrypt.genSalt(12);
    user.passwordHash = await bcrypt.hash(dto.newPassword, salt);
    user.tokenVersion = (user.tokenVersion || 1) + 1;
    await this.userRepo.save(user);
    await this.revokeAllDbSessions(user.id);
    await this.clearLoginLockouts(user.email, user.username);

    return {
      success: true,
      message: 'Password updated successfully.',
    };
  }

  /**
   * Generates a single legacy token (15m expiry)
   */
  generateToken(userId: string): string {
    return this.generateTokenPair(userId).accessToken;
  }

  /**
   * Generates short-lived access token (15m) and long-lived refresh token (7d)
   */
  generateTokenPair(
    userId: string,
    email?: string,
    username?: string,
    role?: string,
    organizationId?: string | null,
    departmentId?: string | null,
    tokenVersion = 1,
    sessionId?: string,
  ): TokenPair {
    const accessJti = randomUUID();
    const refreshJti = randomUUID();

    const accessToken = jwt.sign(
      {
        id: userId,
        email,
        username,
        role,
        organizationId: organizationId || null,
        departmentId: departmentId || null,
        tokenVersion,
        ...(sessionId ? { sid: sessionId } : {}),
        jti: accessJti,
        type: 'access',
      },
      this.jwtSecret,
      { expiresIn: '15m' },
    );

    const refreshToken = jwt.sign(
      {
        id: userId,
        email,
        username,
        role,
        organizationId: organizationId || null,
        departmentId: departmentId || null,
        tokenVersion,
        ...(sessionId ? { sid: sessionId } : {}),
        jti: refreshJti,
        type: 'refresh',
      },
      this.jwtRefreshSecret,
      { expiresIn: '7d' },
    );

    return {
      accessToken,
      refreshToken,
      accessJti,
      refreshJti,
    };
  }

  private hashOtp(otp: string): string {
    return createHash('sha256').update(otp, 'utf8').digest('hex');
  }

  private safeCompareHex(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    return timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  }

  /**
   * Generates a 6-digit password reset OTP and dispatches via EmailService.
   * Always returns a generic success response to prevent account enumeration.
   */
  async forgotPassword(dto: ForgotPasswordDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const cooldownKey = `otp_cooldown:${normalizedEmail}`;
    const inCooldown = await this.redisService.get(cooldownKey);

    if (inCooldown) {
      return {
        success: true,
        message: 'If an account exists for that email, a 6-digit verification code has been sent.',
        cooldownSeconds: 45,
      };
    }

    const user = await this.userRepo
      .createQueryBuilder('user')
      .where('LOWER(user.email) = LOWER(:email)', { email: normalizedEmail })
      .getOne();

    let deliveryMode: 'email' | 'outbox_console' | 'suppressed' = 'suppressed';

    if (user && user.status === UserAccountStatus.ACTIVE) {
      const otp = String(randomInt(100000, 1000000));
      const otpHash = this.hashOtp(otp);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      if (this.otpRepo) {
        await this.otpRepo
          .createQueryBuilder()
          .update(AuthVerificationOtp)
          .set({ usedAt: new Date() })
          .where('LOWER(email) = LOWER(:email)', { email: normalizedEmail })
          .andWhere('purpose = :purpose', { purpose: OtpPurpose.PASSWORD_RESET })
          .andWhere('used_at IS NULL')
          .execute();

        const record = this.otpRepo.create({
          userId: user.id,
          email: normalizedEmail,
          otpHash,
          purpose: OtpPurpose.PASSWORD_RESET,
          attempts: 0,
          expiresAt,
          usedAt: null,
        });
        await this.otpRepo.save(record);
      } else {
        await this.redisService.set(
          `otp_fallback:${normalizedEmail}`,
          JSON.stringify({ userId: user.id, otpHash, attempts: 0, expiresAt: expiresAt.toISOString() }),
          600,
        );
      }

      await this.redisService.set(cooldownKey, '1', 45);

      const html = `
        <div style="font-family: Georgia, serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #FAF7F0; color: #202920; border: 1px solid #E4DCCB;">
          <h2 style="margin: 0 0 12px; color: #3E6248;">Cambium Research · Password Reset</h2>
          <p style="font-family: sans-serif; font-size: 14px; line-height: 1.6;">
            Use the 6-digit verification code below to reset your Cambium password. This code expires in 10 minutes.
          </p>
          <div style="margin: 20px 0; padding: 14px 20px; background: #F2EBDD; border: 1px solid #E4DCCB; font-family: monospace; font-size: 28px; font-weight: 700; letter-spacing: 6px; text-align: center; color: #202920;">
            ${otp}
          </div>
          <p style="font-family: sans-serif; font-size: 12px; color: #62685E;">
            If you did not request this code, you can safely ignore this message.
          </p>
          <p style="font-family: sans-serif; font-size: 11px; color: #62685E; border-top: 1px solid #E4DCCB; padding-top: 12px; margin-top: 16px;">
            Cambium Research · Never share this code.
          </p>
        </div>
      `;

      if (this.emailService) {
        const res = await this.emailService.sendMail(
          user.email,
          'Cambium Research · Your 6-digit verification code',
          html,
        );
        if (!res.success && !res.isMockFallback) {
          this.logger.warn(`Password reset email delivery failed for account ${user.id}`);
        }
        deliveryMode = res.isMockFallback ? 'outbox_console' : 'email';
      } else {
        deliveryMode = 'outbox_console';
      }

      if (deliveryMode === 'outbox_console' && process.env.NODE_ENV !== 'production') {
        this.logger.warn(`[DEV/PILOT OTP OUTBOX] Password reset code for ${normalizedEmail}: ${otp}`);
      }
    }

    // Always return an identical response shape so callers cannot enumerate valid accounts.
    return {
      success: true,
      message: 'If an account exists for that email, a 6-digit verification code has been sent.',
      cooldownSeconds: 45,
    };
  }

  /**
   * Verifies a 6-digit password reset OTP and issues a single-use 10-minute resetToken JWT.
   */
  async verifyOtp(dto: VerifyOtpDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const candidateHash = this.hashOtp(dto.otp.trim());

    if (this.otpRepo) {
      const record = await this.otpRepo
        .createQueryBuilder('otp')
        .where('LOWER(otp.email) = LOWER(:email)', { email: normalizedEmail })
        .andWhere('otp.purpose = :purpose', { purpose: OtpPurpose.PASSWORD_RESET })
        .andWhere('otp.used_at IS NULL')
        .orderBy('otp.created_at', 'DESC')
        .getOne();

      if (!record) {
        throw new UnauthorizedException('Invalid or expired verification code.');
      }

      if (record.expiresAt.getTime() < Date.now()) {
        await this.otpRepo
          .createQueryBuilder()
          .update(AuthVerificationOtp)
          .set({ usedAt: new Date() })
          .where('id = :id AND used_at IS NULL', { id: record.id })
          .execute();
        throw new UnauthorizedException('Verification code has expired. Please request a new code.');
      }

      if (record.attempts >= 5) {
        throw new UnauthorizedException('Maximum verification attempts exceeded. Please request a new code.');
      }

      if (!this.safeCompareHex(candidateHash, record.otpHash)) {
        await this.otpRepo
          .createQueryBuilder()
          .update(AuthVerificationOtp)
          .set({ attempts: () => 'attempts + 1' })
          .where('id = :id AND used_at IS NULL AND attempts < 5', { id: record.id })
          .execute();
        throw new UnauthorizedException('Invalid verification code.');
      }

      // Atomic conditional consume prevents concurrent OTP replay races (CAN-07)
      const consumeRes = await this.otpRepo
        .createQueryBuilder()
        .update(AuthVerificationOtp)
        .set({ usedAt: new Date() })
        .where('id = :id', { id: record.id })
        .andWhere('used_at IS NULL')
        .andWhere('expires_at > NOW()')
        .andWhere('attempts < 5')
        .execute();

      if (!consumeRes?.affected) {
        throw new UnauthorizedException('Verification code has already been used or expired.');
      }

      const resetJti = randomUUID();
      const resetToken = jwt.sign(
        {
          id: record.userId,
          email: normalizedEmail,
          type: 'password_reset',
          purpose: 'password_reset',
          jti: resetJti,
        },
        this.jwtSecret,
        { expiresIn: '10m' },
      );

      return {
        success: true,
        resetToken,
        message: 'Verification code confirmed. You may now set a new password.',
      };
    }

    // Redis fallback for unit tests without TypeORM repository
    const raw = await this.redisService.get(`otp_fallback:${normalizedEmail}`);
    if (!raw) {
      throw new UnauthorizedException('Invalid or expired verification code.');
    }
    let parsed: { userId?: string; otpHash?: string; attempts?: number; expiresAt?: string };
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new UnauthorizedException('Invalid or expired verification code.');
    }
    if (new Date(parsed.expiresAt).getTime() < Date.now()) {
      throw new UnauthorizedException('Verification code has expired. Please request a new code.');
    }
    if ((parsed.attempts || 0) >= 5) {
      throw new UnauthorizedException('Maximum verification attempts exceeded. Please request a new code.');
    }
    if (!this.safeCompareHex(candidateHash, parsed.otpHash)) {
      parsed.attempts = (parsed.attempts || 0) + 1;
      await this.redisService.set(`otp_fallback:${normalizedEmail}`, JSON.stringify(parsed), 600);
      throw new UnauthorizedException('Invalid verification code.');
    }

    // Single-use invalidation in fallback mode
    if (typeof (this.redisService as any).del === 'function') {
      await (this.redisService as any).del(`otp_fallback:${normalizedEmail}`);
    } else {
      await this.redisService.set(`otp_fallback:${normalizedEmail}`, '', 1);
    }

    const resetToken = jwt.sign(
      {
        id: parsed.userId,
        email: normalizedEmail,
        type: 'password_reset',
        purpose: 'password_reset',
        jti: randomUUID(),
      },
      this.jwtSecret,
      { expiresIn: '10m' },
    );

    return {
      success: true,
      resetToken,
      message: 'Verification code confirmed. You may now set a new password.',
    };
  }

  /**
   * Completes password reset with a single-use resetToken and revokes all active sessions.
   */
  async resetPassword(dto: ResetPasswordDto) {
    let decoded: { id: string; email?: string; purpose?: string; jti?: string; exp?: number };
    try {
      decoded = jwt.verify(dto.resetToken, this.jwtSecret, { algorithms: ['HS256'] }) as any;
    } catch {
      throw new UnauthorizedException('Reset session has expired or is invalid. Please request a new code.');
    }

    if (decoded.purpose !== 'password_reset' || !decoded.id || !decoded.jti) {
      throw new UnauthorizedException('Invalid password reset token.');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const remainingTtl = decoded.exp ? Math.max(decoded.exp - nowSec, 60) : 600;

    // Atomically claim the reset token JTI first to block concurrent single-use replay
    if (typeof (this.redisService as any).setIfNotExists === 'function') {
      const claimed = await (this.redisService as any).setIfNotExists(
        `blacklist:jti:${decoded.jti}`,
        'revoked',
        remainingTtl,
      );
      if (!claimed) {
        throw new UnauthorizedException('This reset link has already been used.');
      }
    } else {
      const alreadyUsed = await this.redisService.isBlacklisted(decoded.jti);
      if (alreadyUsed) {
        throw new UnauthorizedException('This reset link has already been used.');
      }
      await this.redisService.blacklistJti(decoded.jti, remainingTtl);
    }

    const user = await this.userRepo.findOne({ where: { id: decoded.id } });
    if (!user) {
      throw new NotFoundException('User account not found.');
    }

    const salt = await bcrypt.genSalt(12);
    user.passwordHash = await bcrypt.hash(dto.newPassword, salt);
    user.tokenVersion = (user.tokenVersion ?? 1) + 1;
    await this.userRepo.save(user);
    await this.revokeAllDbSessions(user.id);
    await this.clearLoginLockouts(user.email, user.username);
    await this.redisService.blacklistJti(decoded.jti, remainingTtl);

    return {
      success: true,
      message: 'Password updated successfully. All previous sessions have been revoked.',
    };
  }

  /**
   * Exchanges a GitHub OAuth authorization code for verified GitHub identity and issues Cambium JWTs.
   */
  async githubLogin(dto: GithubLoginDto, meta?: AuthRequestMeta) {
    const clientId = process.env.GITHUB_CLIENT_ID;
    const clientSecret = process.env.GITHUB_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      throw new BadRequestException(
        'GitHub OAuth is not configured on this server (missing GITHUB_CLIENT_ID/GITHUB_CLIENT_SECRET).',
      );
    }

    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code: dto.code,
        redirect_uri: dto.redirectUri,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!tokenRes.ok) {
      throw new UnauthorizedException('Failed to exchange GitHub authorization code.');
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string; error_description?: string };
    if (!tokenData.access_token) {
      throw new UnauthorizedException(tokenData.error_description || 'Invalid GitHub authorization code.');
    }

    const ghHeaders = {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Cambium-Research-Auth',
    };

    const userRes = await fetch('https://api.github.com/user', {
      headers: ghHeaders,
      signal: AbortSignal.timeout(10000),
    });
    if (!userRes.ok) {
      throw new UnauthorizedException('Unable to retrieve GitHub user profile.');
    }
    const ghUser = (await userRes.json()) as {
      login: string;
      name?: string;
      email?: string;
      company?: string;
      avatar_url?: string;
    };

    let verifiedEmail = ghUser.email;
    if (!verifiedEmail) {
      const emailsRes = await fetch('https://api.github.com/user/emails', {
        headers: ghHeaders,
        signal: AbortSignal.timeout(10000),
      });
      if (emailsRes.ok) {
        const emails = (await emailsRes.json()) as Array<{ email: string; primary: boolean; verified: boolean }>;
        const primary = emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified);
        verifiedEmail = primary?.email;
      }
    }

    if (!verifiedEmail) {
      throw new BadRequestException('A verified primary email on your GitHub account is required.');
    }

    const normalizedEmail = verifiedEmail.trim().toLowerCase();
    let user: User | null = null;
    try {
      user = await this.userRepo
        .createQueryBuilder('u')
        .leftJoinAndSelect('u.researchInterests', 'interest')
        .where('LOWER(u.email) = LOWER(:email)', { email: normalizedEmail })
        .getOne();
    } catch {
      user = await this.userRepo.findOne({
        where: { email: normalizedEmail },
        relations: { researchInterests: true },
      });
    }

    const ghPhotoUrl =
      typeof ghUser.avatar_url === 'string' && /^https?:\/\//i.test(ghUser.avatar_url)
        ? ghUser.avatar_url
        : undefined;

    if (!user) {
      const baseUsername = (ghUser.login || normalizedEmail.split('@')[0])
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 40);
      let username = baseUsername;
      const conflict = await this.userRepo.findOne({ where: { username } });
      if (conflict) {
        username = `${baseUsername}_${randomBytes(2).toString('hex')}`;
      }

      const placeholderHash = await bcrypt.hash(randomBytes(24).toString('hex'), 12);
      user = this.userRepo.create({
        username,
        email: normalizedEmail,
        passwordHash: placeholderHash,
        fullName: ghUser.name || ghUser.login,
        institution: ghUser.company || undefined,
        avatarUrl: ghPhotoUrl || null,
        role: UserRole.RESEARCHER,
        status: UserAccountStatus.ACTIVE,
        tokenVersion: 1,
      });
      user = await this.userRepo.save(user);
    } else if (ghPhotoUrl && !user.avatarUrl) {
      user.avatarUrl = ghPhotoUrl;
      await this.userRepo.save(user);
    }

    if (user.status !== UserAccountStatus.ACTIVE) {
      throw new UnauthorizedException(`Account is ${user.status.toLowerCase()}. Please contact your institutional administrator.`);
    }

    await this.clearLoginLockouts(user.email, user.username);

    const sessionId = await this.createUserSession(user.id, meta);
    const tokens = this.generateTokenPair(
      user.id,
      user.email,
      user.username,
      user.role,
      user.organizationId,
      user.departmentId,
      user.tokenVersion ?? 1,
      sessionId,
    );

    return {
      success: true,
      message: 'GitHub OAuth authentication successful',
      token: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: this.buildAuthUserPayload(user, ghPhotoUrl),
    };
  }

  private async resolveInterests(rawList?: string[]): Promise<ResearchInterest[]> {
    if (!rawList || !Array.isArray(rawList) || rawList.length === 0) {
      return [];
    }

    const resolved: ResearchInterest[] = [];
    for (const item of rawList) {
      const trimmed = item.trim();
      if (!trimmed) continue;
      const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-');

      let interest = await this.interestRepo.findOne({ where: { slug } });
      if (!interest) {
        interest = this.interestRepo.create({ name: trimmed, slug });
        interest = await this.interestRepo.save(interest);
      }
      resolved.push(interest);
    }
    return resolved;
  }

  /**
   * Immediately invalidates all existing JWT sessions for a user by incrementing tokenVersion,
   * and returns a fresh access/refresh token pair for the caller's active device.
   */
  async revokeAllSessions(userId: string, meta?: AuthRequestMeta) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: { researchInterests: true },
    });
    if (!user) {
      throw new NotFoundException('Authenticated user account not found.');
    }

    user.tokenVersion = (user.tokenVersion || 1) + 1;
    await this.userRepo.save(user);
    await this.revokeAllDbSessions(user.id);
    const newSessionId = await this.createUserSession(user.id, meta);

    const tokens = this.generateTokenPair(
      user.id,
      user.email,
      user.username,
      user.role,
      user.organizationId,
      user.departmentId,
      user.tokenVersion,
      newSessionId,
    );
    return {
      success: true,
      message: 'All other active sessions have been revoked.',
      tokenVersion: user.tokenVersion,
      token: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }
}
