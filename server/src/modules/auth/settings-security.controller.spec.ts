import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import {
  SettingsSecurityController,
  CreateOrgInviteDto,
  generateBase32Secret,
  computeTotpCode,
  verifyTotpCode,
  encryptTotpSecret,
  decryptTotpSecret,
} from './settings-security.controller';
import { ROLES_KEY } from './decorators/roles.decorator';
import { UserRole } from '../users/entities/user.entity';

describe('SettingsSecurityController (RFC 6238 TOTP 2FA, Sessions & Org Invites)', () => {
  let controller: SettingsSecurityController;
  let dataSource: any;
  const user = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'scholar@mit.edu',
    role: UserRole.UNIVERSITY_LEADERSHIP,
    organizationId: 'org-1',
  } as any;

  beforeEach(() => {
    dataSource = { query: vi.fn().mockResolvedValue([]) };
    controller = new SettingsSecurityController(dataSource);
  });

  it('generates and verifies RFC 6238 6-digit TOTP codes accurately', () => {
    const secret = generateBase32Secret(20);
    const nowSec = 1_760_000_000;
    const valid = computeTotpCode(secret, nowSec);
    expect(valid).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, valid, nowSec)).toBe(true);
    expect(verifyTotpCode(secret, valid, nowSec + 25)).toBe(true);
    expect(verifyTotpCode(secret, '000000', nowSec)).toBe(false);
    expect(verifyTotpCode(secret, 'abc123', nowSec)).toBe(false);
  });

  it('enrolls and activates 2FA with encrypted AES-256-GCM secret storage', async () => {
    // OAuth-only account with 2FA disabled (no password_hash required for initial setup)
    dataSource.query.mockResolvedValueOnce([
      { password_hash: null, totp_secret: null, totp_enabled: false },
    ]);
    dataSource.query.mockResolvedValueOnce([]);
    const setup = await controller.setupTwoFactor(user);
    expect(setup.otpauthUri).toContain('otpauth://totp/');
    const storedSecret = dataSource.query.mock.calls[1][1][1];
    expect(storedSecret).toMatch(/^enc:v1:/);
    expect(storedSecret).not.toContain(setup.secret);
    expect(decryptTotpSecret(storedSecret)).toBe(setup.secret);
    expect(decryptTotpSecret(setup.secret)).toBe(setup.secret); // legacy plaintext compat

    const validCode = computeTotpCode(setup.secret);

    dataSource.query.mockResolvedValueOnce([{ totp_secret: storedSecret }]);
    dataSource.query.mockResolvedValueOnce([]);
    const verified = await controller.verifyTwoFactor({ code: validCode }, user);
    expect(verified).toEqual({ success: true, enabled: true });

    dataSource.query.mockResolvedValueOnce([{ totp_secret: encryptTotpSecret(setup.secret) }]);
    await expect(controller.verifyTwoFactor({ code: '123456' }, user)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('revokes caller-owned session and returns 404 when absent', async () => {
    dataSource.query.mockResolvedValueOnce([{ id: 'sess-1' }]);
    const ok = await controller.revokeSession('22222222-2222-4222-8222-222222222222', user);
    expect(ok.success).toBe(true);

    dataSource.query.mockResolvedValueOnce([]);
    await expect(
      controller.revokeSession('33333333-3333-4333-8333-333333333333', user),
    ).rejects.toThrow(NotFoundException);
  });

  it('creates persistent organization invite with hashed token and dispatches via sendMail', async () => {
    const emailService = {
      sendMail: vi.fn().mockResolvedValue({ success: true, isMockFallback: false }),
    } as any;
    const ctrlWithEmail = new SettingsSecurityController(dataSource, emailService);

    dataSource.query.mockResolvedValueOnce([
      { id: 'inv-1', email: 'coauthor@oxford.ac.uk', role: UserRole.PI, status: 'PENDING' },
    ]);
    const res = await ctrlWithEmail.createInvite(
      { email: 'CoAuthor@Oxford.ac.uk', role: UserRole.PI },
      user,
    );
    expect(res.success).toBe(true);
    expect(res.emailDispatched).toBe(true);
    expect(res.data.email).toBe('coauthor@oxford.ac.uk');
    expect(emailService.sendMail).toHaveBeenCalledTimes(1);
    const params = dataSource.query.mock.calls[0][1];
    expect(params[2]).toBe('coauthor@oxford.ac.uk');
    expect(params[4]).toMatch(/^[a-f0-9]{64}$/); // SHA-256 token_hash

    // Guard metadata enforces admin roles on POST /invites
    const requiredRoles = Reflect.getMetadata(ROLES_KEY, SettingsSecurityController.prototype.createInvite);
    expect(requiredRoles).toContain(UserRole.SUPER_ADMIN);
    expect(requiredRoles).toContain(UserRole.RD_DIRECTOR);
  });

  it('validates CreateOrgInviteDto.role strictly against UserRole enum', async () => {
    const validDto = plainToInstance(CreateOrgInviteDto, {
      email: 'pi@mit.edu',
      role: UserRole.RD_DIRECTOR,
    });
    expect(await validate(validDto)).toHaveLength(0);

    const invalidDto = plainToInstance(CreateOrgInviteDto, {
      email: 'pi@mit.edu',
      role: 'NotARealRole',
    });
    expect((await validate(invalidDto)).length).toBeGreaterThan(0);
  });
});
