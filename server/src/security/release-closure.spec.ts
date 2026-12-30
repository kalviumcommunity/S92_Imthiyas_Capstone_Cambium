import { describe, it, expect, vi, afterEach } from 'vitest';
import * as jwt from 'jsonwebtoken';
import { ForbiddenException, ServiceUnavailableException, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { JwtAuthGuard } from '../modules/auth/guards/jwt-auth.guard';
import { BillingService } from '../modules/billing/billing.service';
import { UploadService } from '../modules/upload/upload.service';
import { assertTenantRecordAccess } from '../modules/institution/institution-access.util';
import { AuditService } from '../modules/audit/audit.service';
import { CommunityService } from '../modules/community/community.service';
import { UserRole } from '../modules/users/entities/user.entity';
import { SubscriptionTier } from '../modules/billing/entities/subscription.entity';

describe('Release Closure Sprint — Security & Data Integrity Regressions', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevJwtSecret = process.env.JWT_SECRET;
  const prevStripeKey = process.env.STRIPE_SECRET_KEY;
  const prevHmacSecret = process.env.AUDIT_HMAC_SECRET;

  afterEach(() => {
    process.env.NODE_ENV = prevNodeEnv;
    process.env.JWT_SECRET = prevJwtSecret;
    if (prevStripeKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevStripeKey;
    if (prevHmacSecret === undefined) delete process.env.AUDIT_HMAC_SECRET;
    else process.env.AUDIT_HMAC_SECRET = prevHmacSecret;
  });

  it('SEC-03: JwtAuthGuard rejects JWT missing type="access" or typed password_reset', async () => {
    process.env.JWT_SECRET = 'release-closure-test-secret-32-chars!!';
    const guard = new JwtAuthGuard();
    const makeCtx = (token: string) =>
      ({
        switchToHttp: () => ({
          getRequest: () => ({ headers: { authorization: `Bearer ${token}` }, cookies: {} }),
        }),
      }) as any;

    const noTypeToken = jwt.sign({ id: 'u1', email: 'a@b.edu' }, process.env.JWT_SECRET);
    const resetToken = jwt.sign(
      { id: 'u1', email: 'a@b.edu', type: 'password_reset' },
      process.env.JWT_SECRET,
    );

    await expect(guard.canActivate(makeCtx(noTypeToken))).rejects.toThrow(UnauthorizedException);
    await expect(guard.canActivate(makeCtx(resetToken))).rejects.toThrow(UnauthorizedException);
  });

  it('SEC-01: BillingService fails closed in production instead of activating mock tier', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.STRIPE_SECRET_KEY;
    const svc = new BillingService({} as any, {} as any);

    await expect(
      svc.createOrUpdateSubscription('u1', { tier: SubscriptionTier.ENTERPRISE, cycle: 'monthly' } as any),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('SEC-07: UploadService rejects empty MIME, blocks non-member workspace upload & collaborator delete', async () => {
    const svc = new UploadService(
      {
        findOne: vi.fn().mockResolvedValue({
          id: 'art-1',
          uploaderId: 'owner-1',
          workspaceId: 'ws-1',
          filePath: '/tmp/nonexistent.pdf',
          originalName: 'paper.pdf',
          sanitizedName: 'paper.pdf',
          storedFileName: 'art-1-paper.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 100,
          sha256Hash: 'abc',
          dataClassification: 'CONFIDENTIAL',
          aiProcessingAllowed: false,
          uploadedAt: new Date(),
        }),
      } as any,
      { findOne: vi.fn().mockResolvedValue(null) } as any,
      undefined,
    );

    expect(() =>
      svc.validateFile({ originalname: 'paper.pdf', size: 100, mimetype: '' }),
    ).toThrow(BadRequestException);

    await expect(
      svc.saveArtifact(
        {
          originalname: 'paper.pdf',
          size: 10,
          mimetype: 'application/pdf',
          buffer: Buffer.from('%PDF-1.4\n'),
        },
        'outsider-1',
        { workspaceId: 'ws-1' },
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(svc.deleteArtifact('art-1', 'collaborator-2', false)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('SEC-08: assertTenantRecordAccess fails closed when organizationId is null for non-SuperAdmin', () => {
    expect(() =>
      assertTenantRecordAccess(
        { id: 'u1', email: 'pi@edu', role: UserRole.RD_DIRECTOR, organizationId: null },
        { organizationId: 'org-1', ownerUserId: 'u2' },
      ),
    ).toThrow(ForbiddenException);
  });

  it('SEC-10: AuditService does not return fabricated fallback events in production', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.AUDIT_HMAC_SECRET;
    const svc = new AuditService(undefined);
    const result = await svc.getAuditLogs({});
    expect(result).toEqual({ logs: [], total: 0 });
    await expect(
      svc.exportSignedProof({ id: 'admin-1', role: 'SuperAdmin' } as any),
    ).rejects.toThrow('AUDIT_HMAC_SECRET');
  });

  it('API-01: CommunityService blocks adding comments to HIDDEN posts', async () => {
    const svc = new CommunityService(
      { findOne: vi.fn().mockResolvedValue({ id: 'post-h', moderationStatus: 'HIDDEN' }) } as any,
      {} as any,
      {} as any,
      {} as any,
    );
    await expect(svc.addComment('post-h', 'u1', { content: 'test' } as any)).rejects.toThrow();
  });
});
