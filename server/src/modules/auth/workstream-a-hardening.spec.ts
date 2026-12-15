import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { AuthService } from './auth.service';
import { SamlService } from './saml/saml.service';
import { SamlController } from './saml/saml.controller';
import { UserAccountStatus, UserRole } from '../users/entities/user.entity';

describe('Workstream A — Identity, PasswordHash, OAuth tokenVersion & SAML XML-DSig Hardening', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('strips passwordHash from getMe responses even when present on repository entity', async () => {
    const userRepo: any = {
      findOne: vi.fn().mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        username: 'scholar1',
        email: 'scholar1@mit.edu',
        passwordHash: '$2a$12$must_never_leak',
        role: UserRole.RESEARCHER,
        researchInterests: [],
      }),
    };
    const authService = new AuthService(userRepo, {} as any, {} as any);
    const res = await authService.getMe('11111111-1111-4111-8111-111111111111');
    expect((res.user as any).passwordHash).toBeUndefined();
    expect(res.user.email).toBe('scholar1@mit.edu');
  });

  it('blocks unverified ORCID login in production without OAuth authorization code', async () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'test-prod-jwt-secret-32-chars-minimum';
    process.env.JWT_REFRESH_SECRET = 'test-prod-refresh-secret-32-chars';
    delete process.env.ORCID_CLIENT_ID;
    delete process.env.ORCID_CLIENT_SECRET;

    const authService = new AuthService({} as any, {} as any, {} as any);
    await expect(
      authService.orcidLogin({ orcid: '0000-0002-1825-0097' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('preserves user.tokenVersion and rejects SUSPENDED accounts in refreshSession', async () => {
    const userRepo: any = {
      findOne: vi.fn().mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        username: 'scholar1',
        email: 'scholar1@mit.edu',
        role: UserRole.RESEARCHER,
        status: UserAccountStatus.ACTIVE,
        tokenVersion: 4,
        researchInterests: [],
      }),
    };
    const redis: any = {
      isBlacklisted: vi.fn().mockResolvedValue(false),
      blacklistJti: vi.fn().mockResolvedValue(undefined),
    };
    const authService = new AuthService(userRepo, {} as any, redis);
    const initial = authService.generateTokenPair(
      '11111111-1111-4111-8111-111111111111',
      'scholar1@mit.edu',
      'scholar1',
      UserRole.RESEARCHER,
      null,
      null,
      4,
    );

    const refreshed = await authService.refreshSession(initial.refreshToken);
    const decoded = jwt.decode(refreshed.token) as any;
    expect(decoded.tokenVersion).toBe(4);

    // Suspended account cannot refresh
    userRepo.findOne.mockResolvedValueOnce({
      id: '11111111-1111-4111-8111-111111111111',
      status: UserAccountStatus.SUSPENDED,
      tokenVersion: 4,
    });
    await expect(authService.refreshSession(refreshed.refreshToken)).rejects.toThrow(UnauthorizedException);
  });

  it('deletes Redis otp_fallback key after successful verifyOtp to prevent replay', async () => {
    const store = new Map<string, string>();
    const redis: any = {
      get: vi.fn(async (k: string) => store.get(k) || null),
      set: vi.fn(async (k: string, v: string) => {
        store.set(k, v);
      }),
      del: vi.fn(async (k: string) => {
        store.delete(k);
      }),
    };
    const userRepo: any = {
      createQueryBuilder: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue({
          id: '11111111-1111-4111-8111-111111111111',
          email: 'scholar1@mit.edu',
          status: UserAccountStatus.ACTIVE,
        }),
      }),
    };
    const authService = new AuthService(userRepo, {} as any, redis);
    await authService.forgotPassword({ email: 'scholar1@mit.edu' });

    const payload = JSON.parse(store.get('otp_fallback:scholar1@mit.edu')!);
    expect(payload.otpHash).toBeDefined();

    // Inject known OTP hash directly to verify single-use deletion cleanly
    const code = '654321';
    payload.otpHash = crypto.createHash('sha256').update(code).digest('hex');
    store.set('otp_fallback:scholar1@mit.edu', JSON.stringify(payload));

    const first = await authService.verifyOtp({ email: 'scholar1@mit.edu', otp: code });
    expect(first.success).toBe(true);
    await expect(authService.verifyOtp({ email: 'scholar1@mit.edu', otp: code })).rejects.toThrow(UnauthorizedException);
  });

  it('rejects forged SAML <ds:Signature/> tag when SAML_IDP_CERT is configured and issues valid UUID/roles/jti', async () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    void privateKey;
    const certStub = publicKey.export({ type: 'spki', format: 'pem' }).toString();

    process.env.SAML_IDP_CERT = certStub;
    const samlService = new SamlService();
    const samlController = new SamlController(samlService);
    const mockRes: any = { cookie: vi.fn() };

    const forgedXml = `<saml2p:Response ID="_resp1"><ds:Signature><ds:SignedInfo><ds:Reference URI="#_resp1"><ds:DigestValue>AAAA</ds:DigestValue></ds:Reference></ds:SignedInfo><ds:SignatureValue>ZmFrZQ==</ds:SignatureValue></ds:Signature><saml2:Assertion><saml2:Subject><saml2:NameID>attacker@mit.edu</saml2:NameID></saml2:Subject></saml2:Assertion></saml2p:Response>`;
    await expect(samlController.consumeAssertion(forgedXml, mockRes)).rejects.toThrow(UnauthorizedException);

    const login = samlService.processScholarLogin({
      eppn: 'ada@stanford.edu',
      email: 'ada@stanford.edu',
      fullName: 'Ada Lovelace',
      institution: 'STANFORD University',
      affiliation: 'faculty',
      federation: 'InCommon',
    });
    expect(login.scholar.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(login.scholar.role).toBe(UserRole.PI);
    const decoded = jwt.decode(login.accessToken) as any;
    expect(decoded.jti).toBeDefined();
    expect(decoded.tokenVersion).toBe(1);
  });
});
