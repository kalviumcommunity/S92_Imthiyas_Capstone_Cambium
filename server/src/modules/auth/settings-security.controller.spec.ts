import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  SettingsSecurityController,
  generateBase32Secret,
  computeTotpCode,
  verifyTotpCode,
} from './settings-security.controller';

describe('SettingsSecurityController (RFC 6238 TOTP 2FA, Sessions & Org Invites)', () => {
  let controller: SettingsSecurityController;
  let dataSource: any;
  const user = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'scholar@mit.edu',
    organizationId: null,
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

  it('enrolls and activates 2FA when valid TOTP code is supplied', async () => {
    const setup = await controller.setupTwoFactor(user);
    expect(setup.otpauthUri).toContain('otpauth://totp/');
    const validCode = computeTotpCode(setup.secret);

    dataSource.query.mockResolvedValueOnce([{ totp_secret: setup.secret }]);
    dataSource.query.mockResolvedValueOnce([]);
    const verified = await controller.verifyTwoFactor({ code: validCode }, user);
    expect(verified).toEqual({ success: true, enabled: true });

    dataSource.query.mockResolvedValueOnce([{ totp_secret: setup.secret }]);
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

  it('creates persistent organization invite with hashed token', async () => {
    dataSource.query.mockResolvedValueOnce([
      { id: 'inv-1', email: 'coauthor@oxford.ac.uk', role: 'Senior Scientist', status: 'PENDING' },
    ]);
    const res = await controller.createInvite(
      { email: 'CoAuthor@Oxford.ac.uk', role: 'Senior Scientist' },
      user,
    );
    expect(res.success).toBe(true);
    expect(res.data.email).toBe('coauthor@oxford.ac.uk');
    const params = dataSource.query.mock.calls[0][1];
    expect(params[2]).toBe('coauthor@oxford.ac.uk');
    expect(params[4]).toMatch(/^[a-f0-9]{64}$/); // SHA-256 token_hash
  });
});
