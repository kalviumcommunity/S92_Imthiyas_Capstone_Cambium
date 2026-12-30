import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi, afterEach } from 'vitest';
import * as jwt from 'jsonwebtoken';
import * as bcrypt from 'bcryptjs';
import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { buildRedisTlsOptions } from '../../common/redis/redis-tls.util';
import { getDatabaseConfig } from '../../config/database.config';
import { AuthService } from './auth.service';
import { SettingsSecurityController } from './settings-security.controller';
import { EmailService } from '../email/email.service';
import { SamlController } from './saml/saml.controller';
import { ChatGateway } from '../chat/chat.gateway';
import { getJwtSecret, getJwtRefreshSecret } from './jwt.config';

describe('Security Remediation 004 (Slice 4) — TLS, Sessions, 2FA, WS, Email & SAML', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  describe('TLS certificate verification defaults (RSK-08)', () => {
    it('defaults Redis TLS rejectUnauthorized to true without CA and disallows false in production', () => {
      delete process.env.REDIS_TLS_CA;
      delete process.env.REDIS_TLS_REJECT_UNAUTHORIZED;
      process.env.NODE_ENV = 'development';
      expect(buildRedisTlsOptions('rediss://redis.example.com:6379').tls?.rejectUnauthorized).toBe(true);

      process.env.REDIS_TLS_REJECT_UNAUTHORIZED = 'false';
      expect(buildRedisTlsOptions('rediss://redis.example.com:6379').tls?.rejectUnauthorized).toBe(false);

      process.env.NODE_ENV = 'production';
      expect(buildRedisTlsOptions('rediss://redis.example.com:6379').tls?.rejectUnauthorized).toBe(true);
    });

    it('defaults PostgreSQL TLS rejectUnauthorized to true in prod and blocks false override in production', () => {
      delete process.env.DB_SSL_CA;
      delete process.env.DB_SSL_REJECT_UNAUTHORIZED;
      process.env.NODE_ENV = 'production';
      process.env.POSTGRES_HOST = 'db.supabase.co';
      process.env.DB_SSL = 'true';

      const prodCfg = getDatabaseConfig() as any;
      expect(prodCfg.ssl?.rejectUnauthorized).toBe(true);

      process.env.DB_SSL_REJECT_UNAUTHORIZED = 'false';
      const prodOverride = getDatabaseConfig() as any;
      expect(prodOverride.ssl?.rejectUnauthorized).toBe(true);

      const migSrc = readFileSync(
        resolve(__dirname, '../../../scripts/run-migrations.js'),
        'utf8',
      );
      expect(migSrc).toContain('const rejectUnauthorized = isProd');
      expect(migSrc).not.toContain(': Boolean(sslCa)');

      const schemaSrc = readFileSync(
        resolve(__dirname, '../../../scripts/run-schema.js'),
        'utf8',
      );
      expect(schemaSrc).toContain('const rejectUnauthorized = isProd');
      expect(schemaSrc).not.toContain(': Boolean(sslCa)');

      const initSrc = readFileSync(
        resolve(__dirname, '../../../scripts/init-db.js'),
        'utf8',
      );
      expect(initSrc).toContain('const rejectUnauthorized = isProd');
      expect(initSrc).not.toContain('rejectUnauthorized: false');
    });
  });

  describe('Signed logout & atomic resetPassword JTI (RSK-10)', () => {
    it('ignores unsigned/forged JWTs on logout() and revokes valid signed tokens', async () => {
      const redis = {
        blacklistJti: vi.fn().mockResolvedValue(undefined),
        isBlacklisted: vi.fn().mockResolvedValue(false),
      };
      const ds = { isInitialized: true, query: vi.fn().mockResolvedValue([]) };
      const svc = new AuthService(
        {} as any,
        {} as any,
        redis as any,
        undefined,
        undefined,
        ds as any,
      );

      // Forged token signed with attacker key must NOT blacklist victim jti or revoke victim sid
      const forgedRefresh = jwt.sign(
        { id: 'victim-1', sid: 'sid-victim', jti: 'jti-victim', type: 'refresh' },
        'wrong-attacker-secret',
        { expiresIn: '1h' },
      );
      const forgedAccess = jwt.sign(
        { id: 'victim-1', jti: 'jti-access-victim', type: 'access' },
        'wrong-attacker-secret',
        { expiresIn: '15m' },
      );
      await svc.logout(forgedRefresh, forgedAccess);
      expect(redis.blacklistJti).not.toHaveBeenCalled();
      expect(ds.query).not.toHaveBeenCalled();

      // Valid signed refresh + access tokens DO revoke
      const realRefresh = jwt.sign(
        { id: 'u-1', sid: 'sid-1', jti: 'jti-r-1', type: 'refresh' },
        getJwtRefreshSecret(),
        { expiresIn: '1h' },
      );
      const realAccess = jwt.sign(
        { id: 'u-1', jti: 'jti-a-1', type: 'access' },
        getJwtSecret(),
        { expiresIn: '15m' },
      );
      await svc.logout(realRefresh, realAccess);
      expect(redis.blacklistJti).toHaveBeenCalledWith('jti-r-1', expect.any(Number));
      expect(redis.blacklistJti).toHaveBeenCalledWith('jti-a-1', expect.any(Number));
      expect(ds.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE public.user_sessions SET revoked_at = NOW()'),
        ['sid-1', 'u-1'],
      );
    });

    it('rejects concurrent resetPassword replay via atomic setIfNotExists', async () => {
      const redis = {
        setIfNotExists: vi.fn().mockResolvedValue(false),
        isBlacklisted: vi.fn().mockResolvedValue(false),
        blacklistJti: vi.fn(),
      };
      const userRepo = { findOne: vi.fn(), save: vi.fn() };
      const svc = new AuthService(
        userRepo as any,
        {} as any,
        redis as any,
      );
      const token = jwt.sign(
        { id: 'u-1', purpose: 'password_reset', jti: 'reset-jti-1' },
        getJwtSecret(),
        { expiresIn: '10m' },
      );

      await expect(
        svc.resetPassword({ resetToken: token, newPassword: 'NewStrongPassword!123' } as any),
      ).rejects.toThrow(UnauthorizedException);
      expect(redis.setIfNotExists).toHaveBeenCalledWith(
        'blacklist:jti:reset-jti-1',
        'revoked',
        expect.any(Number),
      );
      expect(userRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('2FA setup step-up authentication (RSK-10)', () => {
    it('blocks password-account enrollment without valid currentPassword and blocks re-enrollment when 2FA enabled without valid TOTP code', async () => {
      const passwordHash = await bcrypt.hash('CorrectHorse!9', 4);
      const query = vi.fn();
      const ctrl = new SettingsSecurityController({ query } as any);

      // Password-based user with 2FA disabled -> requires currentPassword
      query.mockResolvedValueOnce([{ password_hash: passwordHash, totp_secret: null, totp_enabled: false }]);
      await expect(
        ctrl.setupTwoFactor({ id: 'u-1', email: 'u@mit.edu' }, {}),
      ).rejects.toThrow(UnauthorizedException);

      // Wrong password rejected
      query.mockResolvedValueOnce([{ password_hash: passwordHash, totp_secret: null, totp_enabled: false }]);
      await expect(
        ctrl.setupTwoFactor({ id: 'u-1', email: 'u@mit.edu' }, { currentPassword: 'wrong' }),
      ).rejects.toThrow(UnauthorizedException);

      // Valid password succeeds
      query
        .mockResolvedValueOnce([{ password_hash: passwordHash, totp_secret: null, totp_enabled: false }])
        .mockResolvedValueOnce([]);
      const ok = await ctrl.setupTwoFactor(
        { id: 'u-1', email: 'u@mit.edu' },
        { currentPassword: 'CorrectHorse!9' },
      );
      expect(ok.success).toBe(true);
      expect(ok.otpauthUri).toContain('otpauth://totp/');

      // Already-enabled 2FA requires current 6-digit code
      query.mockResolvedValueOnce([{ password_hash: passwordHash, totp_secret: 'enc', totp_enabled: true }]);
      await expect(
        ctrl.setupTwoFactor({ id: 'u-1', email: 'u@mit.edu' }, { currentPassword: 'CorrectHorse!9' }),
      ).rejects.toThrow(UnauthorizedException);

      // OAuth-only initial enrollment allowed when password_hash is null & totp_enabled is false
      query
        .mockResolvedValueOnce([{ password_hash: null, totp_secret: null, totp_enabled: false }])
        .mockResolvedValueOnce([]);
      const oauthOk = await ctrl.setupTwoFactor({ id: 'u-oauth', email: 'o@mit.edu' });
      expect(oauthOk.success).toBe(true);
    });
  });

  describe('WebSocket sid revocation check (RSK-10)', () => {
    it('rejects valid access JWT over WebSocket when user_sessions.revoked_at is set', async () => {
      const ds = {
        isInitialized: true,
        query: vi.fn().mockResolvedValue([{ revoked_at: new Date().toISOString() }]),
      };
      const gw = new ChatGateway(undefined, undefined, undefined, undefined, undefined, undefined, ds as any);
      const token = jwt.sign(
        { id: 'u-1', sid: 'sid-revoked', type: 'access', role: 'Researcher' },
        getJwtSecret(),
        { expiresIn: '15m' },
      );
      const fakeSocket: any = {
        handshake: { auth: { token }, headers: {} },
      };

      const verified = await (gw as any).authenticateSocket(fakeSocket);
      expect(verified).toBeNull();
      expect(ds.query).toHaveBeenCalledWith(
        expect.stringContaining('FROM public.user_sessions'),
        ['sid-revoked', 'u-1'],
      );
    });
  });

  describe('Email HTML escaping & honest production Resend failures (RSK-13)', () => {
    it('escapes HTML payloads and returns success: false on Resend HTTP error in production', async () => {
      process.env.NODE_ENV = 'production';
      process.env.RESEND_API_KEY = 're_test_key_12345';
      let capturedHtml = '';
      global.fetch = vi.fn(async (_url: any, opts: any) => {
        capturedHtml = JSON.parse(opts.body).html;
        return new Response('Forbidden domain', { status: 403 });
      }) as any;

      const svc = new EmailService();
      const res = await svc.sendGrantMatchAlert(
        'scholar@mit.edu',
        '<script>alert(1)</script>',
        {
          title: '<img src=x onerror=alert(2)>',
          organization: 'NSF & "Friends"',
          description: '<svg onload=alert(3)>',
        } as any,
      );

      expect(res.success).toBe(false);
      expect(res.isMockFallback).toBe(false);
      expect(capturedHtml).not.toContain('<script>');
      expect(capturedHtml).not.toContain('<img src=x');
      expect(capturedHtml).not.toContain('<svg onload');
      expect(capturedHtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
      expect(capturedHtml).toContain('&lt;img src=x onerror=alert(2)&gt;');
    });
  });

  describe('SAML production hard-gate (RSK-12)', () => {
    it('fails closed with 503 in production unless SAML_VERIFIED_XML_CRYPTO=true', async () => {
      process.env.NODE_ENV = 'production';
      process.env.SAML_IDP_CERT = 'fake-cert';
      delete process.env.SAML_VERIFIED_XML_CRYPTO;

      const ctrl = new SamlController({} as any);
      await expect(
        ctrl.consumeAssertion('<samlp:Response/>', { cookie: vi.fn() } as any),
      ).rejects.toThrow(ServiceUnavailableException);
    });
  });
});
