import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  BadRequestException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { sanitizePublicUser } from '../common/security/user-projection.util';
import {
  isPrivateOrReservedIp,
  validateSafeExternalUrl,
} from '../common/security/ssrf-validator';
import { validateAlertWebhookUrl } from '../modules/analytics/alert-notifier.service';
import { S3CompatibleStorageProvider } from '../modules/upload/storage/s3-compatible-storage.provider';
import { fetchWithRetry } from '../modules/ingestion/crawlers/crawler-http.util';
import {
  SettingsSecurityController,
  computeTotpCode,
  encryptTotpSecret,
  generateBase32Secret,
} from '../modules/auth/settings-security.controller';
import { RATE_LIMIT_KEY } from '../modules/network/network-rate-limiter.guard';
import { JwtAuthGuard } from '../modules/auth/guards/jwt-auth.guard';
import { getJwtSecret } from '../modules/auth/jwt.config';
import { SamlController } from '../modules/auth/saml/saml.controller';
import { ProjectsService } from '../modules/projects/projects.service';
import { CommunityService } from '../modules/community/community.service';
import { UserRole } from '../modules/users/entities/user.entity';

describe('P2 Programme 005 Option A — High-Leverage Security Closure', () => {
  const originalFetch = global.fetch;
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    global.fetch = originalFetch;
    process.env.NODE_ENV = originalNodeEnv;
    delete process.env.ARTIFACT_S3_ALLOW_PRIVATE_ENDPOINT;
    delete process.env.SAML_IDP_CERT;
    delete process.env.SAML_VERIFIED_XML_CRYPTO;
    vi.restoreAllMocks();
  });

  it('P2-02: sanitizePublicUser strips email, passwordHash, totpSecret, and tokens', () => {
    const raw: any = {
      id: 'u-1',
      username: 'ada',
      fullName: 'Ada Lovelace',
      role: UserRole.RESEARCHER,
      institution: 'Oxford',
      email: 'ada@example.org',
      passwordHash: '$2b$10$secret',
      totpSecret: 'enc:v1:abc',
      tokenVersion: 4,
      resetToken: 'reset-123',
    };
    const projected = sanitizePublicUser(raw);
    expect(projected).toEqual({
      id: 'u-1',
      username: 'ada',
      fullName: 'Ada Lovelace',
      role: UserRole.RESEARCHER,
      institution: 'Oxford',
    });
    expect(JSON.stringify(projected)).not.toContain('ada@example.org');
    expect(JSON.stringify(projected)).not.toContain('passwordHash');
    expect(JSON.stringify(projected)).not.toContain('totpSecret');
    expect(sanitizePublicUser(null)).toBeNull();
  });

  it('P2-02: ProjectsService.getProjectDetails and CommunityService.listReports redact nested User rows', async () => {
    const sensitiveUser = {
      id: 'u-1',
      username: 'pi',
      fullName: 'Dr. PI',
      role: UserRole.PI,
      institution: 'MIT',
      email: 'pi@mit.edu',
      passwordHash: 'secret-hash',
      totpSecret: 'enc:v1:xyz',
    };
    const projectRepo = {
      findOne: vi.fn().mockResolvedValue({
        id: 'p-1',
        ownerId: 'u-1',
        visibility: 'PUBLIC',
        owner: sensitiveUser,
        members: [{ id: 'm-1', userId: 'u-1', status: 'ACCEPTED', user: sensitiveUser }],
        activityLogs: [{ id: 'a-1', actor: sensitiveUser }],
        comments: [{ id: 'c-1', author: sensitiveUser, content: 'Public note' }],
      }),
    };
    const projectsSvc = new ProjectsService(
      projectRepo as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    const details = await projectsSvc.getProjectDetails('p-1');
    const serialized = JSON.stringify(details.data);
    expect(serialized).not.toContain('pi@mit.edu');
    expect(serialized).not.toContain('secret-hash');
    expect(serialized).not.toContain('enc:v1:xyz');
    expect(details.data.owner.fullName).toBe('Dr. PI');

    const communitySvc = new CommunityService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {
        find: vi.fn().mockResolvedValue([
          { id: 'r-1', status: 'OPEN', reporter: sensitiveUser, post: { id: 'post-1' } },
        ]),
      } as any,
    );
    const reports = await communitySvc.listReports();
    expect(JSON.stringify(reports.data)).not.toContain('pi@mit.edu');
    expect(JSON.stringify(reports.data)).not.toContain('secret-hash');
    expect(reports.data[0].reporter?.username).toBe('pi');
  });

  it('P2-04: ssrf-validator blocks NAT64, IPv4-mapped IPv6, metadata, RFC1918, and trailing-dot localhost', async () => {
    expect(isPrivateOrReservedIp('64:ff9b::169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIp('64:ff9b::7f00:1')).toBe(true);
    expect(isPrivateOrReservedIp('64:ff9b:1::10.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:7f00:1')).toBe(true);
    expect(isPrivateOrReservedIp('198.18.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('192.0.2.10')).toBe(true);
    expect(isPrivateOrReservedIp('93.184.216.34')).toBe(false);

    expect(validateAlertWebhookUrl('https://localhost./hook', false)).toBeNull();
    expect(validateAlertWebhookUrl('https://[64:ff9b::169.254.169.254]/hook', true)).toBeNull();
    expect(validateAlertWebhookUrl('https://hooks.example.org/alerts', true)).not.toBeNull();

    await expect(
      validateSafeExternalUrl('https://rebind.example.org/hook', {
        lookup: async () => [{ address: '64:ff9b::127.0.0.1' }],
      }),
    ).rejects.toThrow(BadRequestException);

    const fetchMock = vi.fn();
    global.fetch = fetchMock as any;
    const blockedRes = await fetchWithRetry('https://169.254.169.254/latest/meta-data', { method: 'GET' });
    expect(blockedRes).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('P2-04: S3CompatibleStorageProvider blocks private prod endpoints and sends redirect: error', async () => {
    process.env.NODE_ENV = 'production';
    expect(
      () =>
        new S3CompatibleStorageProvider({
          endpoint: 'https://10.0.0.5:9000',
          bucket: 'cambium',
          region: 'us-east-1',
          accessKeyId: 'ak',
          secretAccessKey: 'sk',
        }),
    ).toThrow(/SSRF/i);

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
      text: async () => '<ListBucketResult><IsTruncated>false</IsTruncated></ListBucketResult>',
    });
    global.fetch = fetchMock as any;

    const provider = new S3CompatibleStorageProvider({
      endpoint: 'https://storage.example.org/s3',
      bucket: 'cambium',
      region: 'auto',
      accessKeyId: 'ak',
      secretAccessKey: 'sk',
    });
    await provider.putObject('uploads/test.pdf', Buffer.from('abc'), 'application/pdf');
    await provider.getObjectBuffer('uploads/test.pdf');
    await provider.exists('uploads/test.pdf');
    await provider.deleteObject('uploads/test.pdf');
    await provider.listKeys('uploads/');
    expect(fetchMock).toHaveBeenCalledTimes(5);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init.redirect).toBe('error');
    }
  });

  it('P2-16: 2FA endpoints enforce @RateLimit metadata and reject TOTP code replay', async () => {
    expect(Reflect.getMetadata(RATE_LIMIT_KEY, SettingsSecurityController.prototype.setupTwoFactor)).toEqual({
      limit: 10,
      windowSeconds: 60,
    });
    expect(Reflect.getMetadata(RATE_LIMIT_KEY, SettingsSecurityController.prototype.verifyTwoFactor)).toEqual({
      limit: 5,
      windowSeconds: 60,
    });
    expect(Reflect.getMetadata(RATE_LIMIT_KEY, SettingsSecurityController.prototype.disableTwoFactor)).toEqual({
      limit: 5,
      windowSeconds: 60,
    });

    const secret = generateBase32Secret(20);
    const enc = encryptTotpSecret(secret);
    const code = computeTotpCode(secret);
    const dataSource = {
      query: vi
        .fn()
        .mockResolvedValueOnce([{ totp_secret: enc }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ totp_secret: enc, totp_enabled: true }]),
    };
    const ctrl = new SettingsSecurityController(dataSource as any);
    const user = { id: 'u-totp-1', email: 'a@b.edu' } as any;

    const ok = await ctrl.verifyTwoFactor({ code }, user);
    expect(ok).toEqual({ success: true, enabled: true });

    await expect(ctrl.disableTwoFactor({ code }, user)).rejects.toThrow(/already used/i);
  });

  it('P2-16: JwtAuthGuard propagates ServiceUnavailableException (503) instead of masking it as 401', async () => {
    const token = jwt.sign(
      { id: 'u-1', role: UserRole.RESEARCHER, type: 'access', tokenVersion: 1 },
      getJwtSecret(),
      { algorithm: 'HS256', expiresIn: '15m' },
    );
    const policyService = {
      verifyAndHydrateSessionState: vi
        .fn()
        .mockRejectedValue(new ServiceUnavailableException('DB unreachable')),
    };
    const guard = new JwtAuthGuard(undefined, policyService as any, undefined);
    const ctx: any = {
      switchToHttp: () => ({
        getRequest: () => ({ headers: { authorization: `Bearer ${token}` }, cookies: {} }),
      }),
    };
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('RSK-12: SamlController fails closed in production without verified xml-crypto flag', async () => {
    process.env.NODE_ENV = 'production';
    const ctrl = new SamlController({} as any);
    await expect(ctrl.consumeAssertion('<xml/>', {} as any)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    process.env.SAML_IDP_CERT = '-----BEGIN CERTIFICATE-----test-----END CERTIFICATE-----';
    await expect(ctrl.consumeAssertion('<xml/>', {} as any)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
