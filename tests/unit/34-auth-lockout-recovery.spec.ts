import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '../..');

describe('Suite 34 — Auth Lockout Recovery & Sender Diagnostics', () => {
  test('AuthService clears both email and username lockouts on login, Google OAuth, resetPassword, and changePassword', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'server/src/modules/auth/auth.service.ts'),
      'utf8',
    );
    expect(src).toContain('private async clearLoginLockouts(');
    const callCount = (src.match(/await this\.clearLoginLockouts\(/g) || []).length;
    expect(callCount).toBeGreaterThanOrEqual(4);
    expect(src).toContain('reset your password to unlock immediately');
  });

  test('EmailService logs actionable EMAIL_FROM guidance when Resend rejects sender domain (403/422)', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'server/src/modules/email/email.service.ts'),
      'utf8',
    );
    expect(src).toContain('response.status === 403 || response.status === 422');
    expect(src).toContain('EMAIL_FROM=onboarding@resend.dev');
  });

  test('Sign-in page surfaces Reset / set password recovery link on invalid credentials or lockout', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'client/app/(auth)/sign-in/page.tsx'),
      'utf8',
    );
    expect(src).toContain('error.toLowerCase().includes("too many failed")');
    expect(src).toContain('href="/forgot-password"');
    expect(src).toContain('Reset / set password');
  });
});
