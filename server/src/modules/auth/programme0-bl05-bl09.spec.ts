import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ForbiddenException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { AuthorizationPolicyService } from './authorization-policy.service';
import { ProjectMemberStatus } from '../projects/entities/project-member.entity';
import { ExecutionComplianceService } from '../institution/execution-compliance.service';
import { ProjectsService } from '../projects/projects.service';
import { EmailService } from '../email/email.service';
import { IdempotencyInterceptor } from '../../common/interceptors/idempotency.interceptor';
import { validateStartupEnvironment } from '../../config/env.validation';
import { UserRole } from '../users/entities/user.entity';
import { of } from 'rxjs';

describe('Programme 0 — BL-05 & BL-09 Security Closure Regression Suite', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
  });

  it('BL-05: assertWorkspaceAccess rejects revoked and expired ACCEPTED memberships', async () => {
    const policy = new AuthorizationPolicyService(
      undefined,
      undefined,
      { findOne: vi.fn().mockResolvedValue({ id: 'proj-1', ownerId: 'owner-1' }) } as any,
      {
        findOne: vi
          .fn()
          .mockResolvedValueOnce({
            projectId: 'proj-1',
            userId: 'u-1',
            status: ProjectMemberStatus.ACCEPTED,
            revokedAt: new Date(),
          })
          .mockResolvedValueOnce({
            projectId: 'proj-1',
            userId: 'u-1',
            status: ProjectMemberStatus.ACCEPTED,
            revokedAt: null,
            expiresAt: new Date(Date.now() - 60_000),
          }),
      } as any,
    );

    await expect(
      policy.assertWorkspaceAccess({ id: 'u-1', role: UserRole.RESEARCHER }, 'proj-1'),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      policy.assertWorkspaceAccess({ id: 'u-1', role: UserRole.RESEARCHER }, 'proj-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('BL-05: submitComplianceProtocol rejects cross-tenant departmentId via validateInstitutionLinkedFks', async () => {
    const dataSource: any = {
      query: vi.fn().mockResolvedValue([{ organization_id: 'org-OTHER' }]),
    };
    const svc = new ExecutionComplianceService(
      {} as any,
      {} as any,
      { create: vi.fn((x: any) => x), save: vi.fn() } as any,
      undefined,
      dataSource,
    );

    await expect(
      svc.submitComplianceProtocol(
        { id: 'u-1', role: UserRole.PI, organizationId: 'org-MINE' },
        {
          departmentId: 'dept-other',
          protocolNumber: 'IRB-2026-01',
          title: 'Study',
          boardName: 'IRB',
        } as any,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('BL-05: ProjectsService blocks missing or cross-org targetGrantId', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { id: 'opp-other', organization_id: 'org-B', created_by_id: 'other-user' },
      ]);
    const svc = new ProjectsService(
      {} as any,
      {} as any,
      {} as any,
      { findOne: vi.fn().mockResolvedValue({ id: 'u-1', role: UserRole.PI, organizationId: 'org-A' }) } as any,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { isInitialized: true, query } as any,
    );

    await expect(
      svc.createProject('u-1', { title: 'Test', targetGrantId: 'opp-missing' } as any),
    ).rejects.toThrow(NotFoundException);
    await expect(
      svc.createProject('u-1', { title: 'Test', targetGrantId: 'opp-other' } as any),
    ).rejects.toThrow(ForbiddenException);
  });

  it('BL-05: EmailService strips CR/LF from to and subject before dispatching to Resend', async () => {
    process.env.RESEND_API_KEY = 're_test_valid_key_1234567890';
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'msg-1' }),
    });
    global.fetch = fetchSpy as any;

    const email = new EmailService();
    await email.sendMail('alice@mit.edu\r\nBcc: evil@attacker.com', 'Hello\r\nInjected: 1', '<p>ok</p>');
    const sentBody = JSON.parse(fetchSpy.mock.calls[0][1].body);
    expect(sentBody.to).not.toMatch(/[\r\n]/);
    expect(sentBody.subject).not.toMatch(/[\r\n]/);
  });

  it('BL-05: env.validation warns when TOTP_ENCRYPTION_KEY unset in prod and rejects short/placeholder values', () => {
    const base = {
      NODE_ENV: 'production',
      JWT_SECRET: 'a'.repeat(40),
      JWT_REFRESH_SECRET: 'b'.repeat(40),
      AUDIT_HMAC_SECRET: 'c'.repeat(40),
      DATABASE_URL: 'postgresql://u:p@db.example.com/cambium',
      CORS_ORIGIN: 'https://cambium-research.vercel.app',
    };
    const res = validateStartupEnvironment(base);
    expect(res.warnings.some((w) => w.includes('TOTP_ENCRYPTION_KEY'))).toBe(true);
    expect(() =>
      validateStartupEnvironment({ ...base, TOTP_ENCRYPTION_KEY: 'too-short' }),
    ).toThrow(/TOTP_ENCRYPTION_KEY/);
  });

  it('BL-09: IdempotencyInterceptor fails closed (503) when PG acquire fails and upserts on completion', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([]) // pgGet -> miss
      .mockRejectedValueOnce(new Error('PG lock timeout')); // pgAcquire -> fail closed!
    const interceptor = new IdempotencyInterceptor(
      { getAllAndOverride: vi.fn().mockReturnValue({}) } as any,
      { getClient: vi.fn().mockReturnValue(null) } as any,
      { isInitialized: true, query } as any,
    );

    const ctx: any = {
      getType: () => 'http',
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'POST',
          path: '/api/v1/proposals',
          headers: { 'idempotency-key': 'k-fail' },
          user: { id: 'u-1' },
        }),
        getResponse: () => ({ statusCode: 201, headersSent: false, setHeader: vi.fn(), status: vi.fn() }),
      }),
    };

    await expect(
      interceptor.intercept(ctx, { handle: () => of({ ok: true }) }),
    ).rejects.toThrow(ServiceUnavailableException);

    // Also verify pgComplete uses INSERT ... ON CONFLICT DO UPDATE (never 0-row UPDATE)
    const queryOk = vi
      .fn()
      .mockResolvedValueOnce([]) // pgGet
      .mockResolvedValueOnce([{ key: 'k-ok' }]) // pgAcquire
      .mockResolvedValueOnce([]); // pgComplete
    const interceptorOk = new IdempotencyInterceptor(
      { getAllAndOverride: vi.fn().mockReturnValue({}) } as any,
      { getClient: vi.fn().mockReturnValue(null) } as any,
      { isInitialized: true, query: queryOk } as any,
    );
    const obs = await interceptorOk.intercept(ctx, { handle: () => of({ ok: true }) });
    await new Promise<void>((resolve, reject) => {
      obs.subscribe({ complete: resolve, error: reject });
    });
    expect(queryOk.mock.calls[2][0]).toContain('ON CONFLICT (key) DO UPDATE');
  });
});
