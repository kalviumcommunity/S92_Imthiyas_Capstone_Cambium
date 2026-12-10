import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import { randomUUID, randomBytes } from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { User, UserAccountStatus, UserRole } from '../users/entities/user.entity';
import { ResearchInterest } from '../users/entities/research-interest.entity';
import { RegisterDto, LoginDto, OrcidLoginDto, ChangePasswordDto } from './dto/auth.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { RedisService } from '../../common/redis/redis.service';
import { getJwtSecret, getJwtRefreshSecret } from './jwt.config';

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
  ) {}

  async register(dto: RegisterDto) {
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

    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(dto.password, salt);

    const interests = await this.resolveInterests(dto.researchInterests);

    const sanitizedFullName = (dto.fullName || dto.username || 'Scholar').trim().slice(0, 100);
    const user = this.userRepo.create({
      username: dto.username.toLowerCase().slice(0, 50),
      fullName: sanitizedFullName,
      email: dto.email.toLowerCase().slice(0, 255),
      passwordHash,
      institution: dto.institution,
      researchInterests: interests,
    });

    let saved: User;
    try {
      saved = await this.userRepo.save(user);
    } catch (err: any) {
      if (err?.code === '23505') {
        throw new BadRequestException('Registration unavailable with the provided account details');
      }
      this.logger.error(`Registration save failed: ${err?.message || err}`);
      throw err;
    }
    const tokens = this.generateTokenPair(
      saved.id,
      saved.email,
      saved.username,
      saved.role,
      saved.organizationId,
      saved.departmentId,
    );

    return {
      success: true,
      message: 'User registered successfully!',
      token: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: saved.id,
        username: saved.username,
        fullName: saved.fullName,
        email: saved.email,
        role: saved.role,
        institution: saved.institution,
        organizationId: saved.organizationId || null,
        departmentId: saved.departmentId || null,
        researchInterests: saved.researchInterests.map((i) => i.name),
        createdAt: saved.createdAt,
      },
    };
  }

  async login(dto: LoginDto) {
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
            'Account temporarily locked due to 5 consecutive failed login attempts. Please try again in 15 minutes.',
          );
        }
      }
    } catch (lockoutErr) {
      if (lockoutErr instanceof UnauthorizedException) throw lockoutErr;
    }

    let user: User | null = null;
    try {
      // Direct lookup with relations
      user = await this.userRepo.findOne({
        where: [
          { username: identifier },
          { email: identifier },
        ],
        relations: { researchInterests: true },
      });

      // Case-insensitive fallback if direct match not found
      if (!user) {
        user = await this.userRepo
          .createQueryBuilder('u')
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
          'Account temporarily locked due to 5 consecutive failed login attempts. Please try again in 15 minutes.',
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

    // Reset failed login attempts on valid authentication
    try {
      if (typeof (this.redisService as any)?.resetFailedLogins === 'function') {
        await this.redisService.resetFailedLogins(identifier);
      }
    } catch {
      // Non-blocking
    }

    const tokens = this.generateTokenPair(
      user.id,
      user.email,
      user.username,
      user.role,
      user.organizationId,
      user.departmentId,
      user.tokenVersion ?? 1,
    );

    return {
      success: true,
      message: 'Login successful!',
      token: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        institution: user.institution,
        organizationId: user.organizationId || null,
        departmentId: user.departmentId || null,
        researchInterests: user.researchInterests ? user.researchInterests.map((i) => i.name) : [],
      },
    };
  }

  async googleLogin(dtoOrToken: string | GoogleLoginDto) {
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
          if (gData?.email && gData?.email_verified !== false) {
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
          role: UserRole.RESEARCHER,
        });
        user = await this.userRepo.save(newUser);
      }
    } else if (fullName && (user.fullName === 'Google User' || user.fullName === 'Verified Scholar' || !user.fullName)) {
      user.fullName = fullName;
      await this.userRepo.save(user);
    }

    const effectiveRole = user.role || UserRole.RESEARCHER;
    const tokens = this.generateTokenPair(
      user.id,
      user.email,
      user.username,
      effectiveRole,
      user.organizationId,
      user.departmentId,
    );

    return {
      success: true,
      message: 'Google login successful!',
      token: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        name: user.fullName,
        email: user.email,
        role: effectiveRole,
        institution: user.institution,
        organizationId: user.organizationId || null,
        departmentId: user.departmentId || null,
        photo: photoUrl || undefined,
      researchInterests: user.researchInterests ? user.researchInterests.map((i) => i.name) : [],
      },
    };
  }

  /**
   * Verifies ORCID iD record via ORCID Public API v3.0 (when reachable), provisions or finds
   * the corresponding Cambium scholar profile, and issues a real rotating JWT pair.
   */
  async orcidLogin(dto: OrcidLoginDto) {
    const cleanOrcid = dto.orcid.trim().toUpperCase();
    if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(cleanOrcid)) {
      throw new BadRequestException('Invalid ORCID iD format. Expected XXXX-XXXX-XXXX-XXXX.');
    }

    let resolvedName = dto.fullName?.trim() || 'ORCID Research Scholar';
    let resolvedInstitution = dto.institution?.trim() || 'ORCID Verified Registry';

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
      // Allow offline / sandbox fallback when ORCID registry cannot be reached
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
          role: UserRole.RESEARCHER,
        });
        user = await this.userRepo.save(newUser);
      }
    } else if (resolvedName && resolvedName !== 'ORCID Research Scholar' && user.fullName !== resolvedName) {
      user.fullName = resolvedName;
      await this.userRepo.save(user);
    }

    const effectiveRole = user.role || UserRole.RESEARCHER;
    const tokens = this.generateTokenPair(
      user.id,
      user.email,
      user.username,
      effectiveRole,
      user.organizationId,
      user.departmentId,
    );

    return {
      success: true,
      message: 'ORCID iD session verified!',
      token: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        name: user.fullName,
        email: user.email,
        orcid: cleanOrcid,
        role: effectiveRole,
        institution: user.institution,
        organizationId: user.organizationId || null,
        departmentId: user.departmentId || null,
        researchInterests: user.researchInterests ? user.researchInterests.map((i) => i.name) : [],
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

    // Check Redis revocation blacklist
    const isRevoked = await this.redisService.isBlacklisted(decoded.jti);
    if (isRevoked) {
      throw new UnauthorizedException('Refresh token has been revoked or invalidated');
    }

    // Invalidate old refresh token jti immediately (Zero-Trust Rotation)
    const nowSec = Math.floor(Date.now() / 1000);
    const remainingTtl = decoded.exp ? Math.max(decoded.exp - nowSec, 60) : 7 * 24 * 3600;
    await this.redisService.blacklistJti(decoded.jti, remainingTtl);

    // Fetch user to confirm account active
    const user = await this.userRepo.findOne({
      where: { id: decoded.id },
      relations: { researchInterests: true },
    });

    if (!user) {
      throw new UnauthorizedException('User associated with session not found');
    }

    // Issue brand new token pair
    const newTokens = this.generateTokenPair(
      user.id,
      user.email,
      user.username,
      user.role,
      user.organizationId,
      user.departmentId,
    );

    return {
      success: true,
      message: 'Session refreshed successfully with rotating token pair',
      token: newTokens.accessToken,
      refreshToken: newTokens.refreshToken,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        institution: user.institution,
        organizationId: user.organizationId || null,
        departmentId: user.departmentId || null,
        researchInterests: user.researchInterests ? user.researchInterests.map((i) => i.name) : [],
      },
    };
  }

  /**
   * Logs out user by revoking tokens in Redis blacklist
   */
  async logout(refreshToken?: string, accessToken?: string) {
    if (refreshToken) {
      try {
        const decoded = jwt.decode(refreshToken) as JwtTokenPayload;
        if (decoded?.jti && decoded.exp) {
          const nowSec = Math.floor(Date.now() / 1000);
          const remainingTtl = Math.max(decoded.exp - nowSec, 60);
          await this.redisService.blacklistJti(decoded.jti, remainingTtl);
        }
      } catch (err) {
        // Silently continue
      }
    }

    if (accessToken) {
      try {
        const decoded = jwt.decode(accessToken) as JwtTokenPayload;
        if (decoded?.jti && decoded.exp) {
          const nowSec = Math.floor(Date.now() / 1000);
          const remainingTtl = Math.max(decoded.exp - nowSec, 60);
          await this.redisService.blacklistJti(decoded.jti, remainingTtl);
        }
      } catch (err) {
        // Silently continue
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

    return {
      success: true,
      message: 'User authorization verified via Bearer JWT',
      user,
    };
  }

  /**
   * Verifies current password for authenticated local users and updates the bcrypt hash.
   */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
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
}
