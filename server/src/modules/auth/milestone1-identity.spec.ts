import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import { AuthService } from './auth.service';
import { AuthorizationPolicyService } from './authorization-policy.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { computeTotpCode, generateBase32Secret } from './settings-security.controller';
import { UserRole, UserAccountStatus } from '../users/entities/user.entity';

describe('Milestone 01 — Identity Enforcement & Unified Authorization', () => {
  let authService: AuthService;
  let userRepo: any;
  let interestRepo: any;
  let redisService: any;
  let dataSource: any;
  let passwordHash: string;

  beforeEach(async () => {
    passwordHash = await bcrypt.hash('StrongPass123!', 4);
    userRepo = {
      createQueryBuilder: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnThis(),
        orWhere: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue(null),
      }),
      create: vi.fn((val) => ({ id: 'user-1', tokenVersion: 1, role: UserRole.RESEARCHER, researchInterests: [], ...val })),
      save: vi.fn(async (val) => val),
      findOne: vi.fn().mockResolvedValue({
        id: 'user-1',
        username: 'alice',
        email: 'alice@mit.edu',
        fullName: 'Dr. Alice',
        passwordHash,
        role: UserRole.RESEARCHER,
        status: UserAccountStatus.ACTIVE,
        tokenVersion: 1,
        researchInterests: [],
      }),
    };
    interestRepo = { findOne: vi.fn(), create: vi.fn(), save: vi.fn() };
    redisService = {
      isBlacklisted: vi.fn().mockResolvedValue(false),
      blacklistJti: vi.fn().mockResolvedValue(undefined),
      isLoginLocked: vi.fn().mockResolvedValue({ locked: false, remaining: 5 }),
      recordFailedLogin: vi.fn().mockResolvedValue({ locked: false, remaining: 4 }),
      resetFailedLogins: vi.fn().mockResolvedValue(undefined),
    };
    dataSource = {
      isInitialized: true,
      query: vi.fn().mockResolvedValue([]),
    };
    authService = new AuthService(userRepo, interestRepo, redisService, undefined, undefined, dataSource);
  });

  it('challenges TOTP_REQUIRED on login when 2FA is enabled and succeeds with valid code', async () => {
    const secret = generateBase32Secret(20);
    dataSource.query.mockResolvedValueOnce([{ totp_enabled: true, totp_secret: secret }]);

    await expect(
      authService.login({ email: 'alice@mit.edu', password: 'StrongPass123!' }),
    ).rejects.toThrow(UnauthorizedException);

    // Invalid code rejected AND consumes failed-attempt lockout counter
    dataSource.query.mockResolvedValueOnce([{ totp_enabled: true, totp_secret: secret }]);
    await expect(
      authService.login({ email: 'alice@mit.edu', password: 'StrongPass123!', totpCode: '000000' }),
    ).rejects.toThrow(UnauthorizedException);
    expect(redisService.recordFailedLogin).toHaveBeenCalledTimes(1);

    // Valid code issues token pair with embedded sid
    const code = computeTotpCode(secret);
    dataSource.query
      .mockResolvedValueOnce([{ totp_enabled: true, totp_secret: secret }])
      .mockResolvedValueOnce([{ id: 'sess-uuid-1' }]);
    const res = await authService.login(
      { email: 'alice@mit.edu', password: 'StrongPass123!', totpCode: code },
      { userAgent: 'Mozilla/5.0 Chrome/130.0', ip: '192.0.2.15' },
    );
    expect(res.success).toBe(true);
    const decoded: any = jwt.decode(res.refreshToken);
    expect(decoded.sid).toBe('sess-uuid-1');
  });

  it('blocks refreshSession when embedded device session (sid) has been revoked', async () => {
    const pair = authService.generateTokenPair('user-1', 'alice@mit.edu', 'alice', UserRole.RESEARCHER, null, null, 1, 'sess-revoked');
    dataSource.query.mockResolvedValueOnce([{ revoked_at: new Date().toISOString() }]);

    await expect(authService.refreshSession(pair.refreshToken)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects invite token email mismatch and marks matching invite ACCEPTED on register', async () => {
    dataSource.query.mockResolvedValueOnce([
      { id: 'inv-1', organization_id: 'org-9', role: 'Researcher', email: 'other@mit.edu' },
    ]);
    await expect(
      authService.register({
        username: 'bob',
        fullName: 'Bob',
        email: 'bob@mit.edu',
        password: 'StrongPass123!',
        inviteToken: 'tok-xyz',
      }),
    ).rejects.toThrow(BadRequestException);

    dataSource.query
      .mockResolvedValueOnce([
        { id: 'inv-1', organization_id: 'org-9', role: UserRole.PI, email: 'bob@mit.edu' },
      ])
      .mockResolvedValueOnce([{ id: 'inv-1', organization_id: 'org-9', role: UserRole.PI }]) // UPDATE ACCEPTED RETURNING
      .mockResolvedValueOnce([{ id: 'sess-new' }]); // INSERT user_sessions

    const res = await authService.register({
      username: 'bob',
      fullName: 'Bob',
      email: 'bob@mit.edu',
      password: 'StrongPass123!',
      inviteToken: 'tok-xyz',
    });
    expect(res.success).toBe(true);
    expect(res.user.organizationId).toBe('org-9');
    expect(res.user.role).toBe(UserRole.PI);
  });

  it('JwtAuthGuard immediately rejects revoked sid and hydrates DB role/org claims', async () => {
    const policy = {
      verifyAndHydrateSessionState: vi.fn().mockResolvedValue({
        role: UserRole.RD_DIRECTOR,
        organizationId: 'org-fresh',
        departmentId: 'dept-fresh',
      }),
    } as any;
    const guard = new JwtAuthGuard(redisService, policy, dataSource);
    const pair = authService.generateTokenPair(
      'user-1',
      'alice@mit.edu',
      'alice',
      UserRole.RESEARCHER,
      null,
      null,
      1,
      'sess-live',
    );

    const req: any = {
      headers: { authorization: `Bearer ${pair.accessToken}` },
      cookies: {},
    };
    const ctx: any = { switchToHttp: () => ({ getRequest: () => req }) };

    // Active session passes and hydrates DB claims
    dataSource.query.mockResolvedValueOnce([{ revoked_at: null }]);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user.role).toBe(UserRole.RD_DIRECTOR);
    expect(req.user.organizationId).toBe('org-fresh');

    // Revoked session immediately rejected with 401
    dataSource.query.mockResolvedValueOnce([{ revoked_at: new Date().toISOString() }]);
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('assertResourceAccess enforces unified ownership/participant/admin boundaries', async () => {
    const policy = new AuthorizationPolicyService();
    const caller = { id: 'u1', email: 'u1@mit.edu', role: UserRole.RESEARCHER } as any;

    await expect(policy.assertResourceAccess(undefined, { type: 'document', ownerId: 'u1' })).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(policy.assertResourceAccess(caller, { type: 'document', ownerId: 'u1' })).resolves.toBeUndefined();
    await expect(policy.assertResourceAccess(caller, { type: 'document', ownerId: 'u2' })).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      policy.assertResourceAccess(caller, { type: 'chat_room', participants: ['u2', 'u3'] }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      policy.assertResourceAccess(caller, { type: 'chat_room', participants: ['u1', 'u3'] }),
    ).resolves.toBeUndefined();
  });
});
