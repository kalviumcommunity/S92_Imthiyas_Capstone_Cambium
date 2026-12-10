import * as fs from 'fs';
import * as path from 'path';
import {
  buildAuthSwitchHref,
  evaluatePasswordCriteria,
  formatAuthError,
  validateEmailInput,
} from '@/lib/auth-helpers';

describe('Suite 17: Cambium Authentication Experience & Safety Invariants', () => {
  const rootDir = path.resolve(__dirname, '../..');
  const read = (rel: string) => fs.readFileSync(path.join(rootDir, rel), 'utf8');

  it('validates email addresses cleanly and returns actionable hints', () => {
    expect(validateEmailInput('')).toBe('Enter your email address.');
    expect(validateEmailInput('not-an-email')).toContain('valid email address');
    expect(validateEmailInput('scholar@mit.edu')).toBeNull();
  });

  it('evaluates sign-up password criteria accurately', () => {
    expect(evaluatePasswordCriteria('abc')).toEqual({
      minLength: false,
      hasLetter: true,
      hasNumberOrSymbol: false,
      score: 1,
    });
    expect(evaluatePasswordCriteria('Cambium2026!')).toEqual({
      minLength: true,
      hasLetter: true,
      hasNumberOrSymbol: true,
      score: 3,
    });
  });

  it('preserves safe internal redirects and strips unsafe external redirects when switching auth routes', () => {
    const safeParams = new URLSearchParams('redirect=%2Fworkspace&notice=auth_required');
    expect(buildAuthSwitchHref('/sign-up', safeParams)).toBe(
      '/sign-up?redirect=%2Fworkspace&notice=auth_required',
    );

    const unsafeParams = new URLSearchParams('redirect=https://evil.example.com');
    expect(buildAuthSwitchHref('/sign-in', unsafeParams)).toBe('/sign-in');
  });

  it('formats network failures consistently for sign-in, sign-up, and password-change', () => {
    expect(formatAuthError(new Error('Failed to fetch'), 'sign-in', 'Fallback')).toContain(
      'Unable to reach the Cambium authentication server',
    );
    expect(formatAuthError(new Error('Failed to fetch'), 'sign-up', 'Fallback')).toContain(
      'Unable to reach the Cambium registration service',
    );
    expect(formatAuthError(new Error('Failed to fetch'), 'password-change', 'Fallback')).toContain(
      'Unable to reach the Cambium security service',
    );
  });

  it('removes infinite SMIL animations and animate-ping from auth flows and enforces Dark Mode classes', () => {
    const authLayout = read('client/app/(auth)/layout.tsx');
    const networkGraph = read('client/components/auth/CambiumAuthNetwork.tsx');
    const forgotPage = read('client/app/(auth)/forgot-password/page.tsx');
    const resetPage = read('client/app/(auth)/reset-password/page.tsx');
    const ssoPage = read('client/app/institution-sso/page.tsx');

    expect(authLayout).toContain('<MotionProvider>');
    expect(authLayout).not.toContain('repeatCount="indefinite"');
    expect(networkGraph).not.toContain('repeatCount="indefinite"');
    expect(networkGraph).toContain('useReducedMotion');

    expect(forgotPage).toContain('dark:text-[#EDEAE2]');
    expect(resetPage).toContain('dark:text-[#EDEAE2]');
    expect(resetPage).not.toContain('animate-ping');
    expect(ssoPage).toContain('dark:bg-[#0E140F]');
    expect(ssoPage).not.toContain('animate-ping');
  });

  it('uses honest institutional access copy and removes fake settings reset dispatch toast', () => {
    const signInPage = read('client/app/(auth)/sign-in/page.tsx');
    const ssoModal = read('client/components/auth/InstitutionalSsoModal.tsx');
    const settingsPage = read('client/app/(protected)/settings/page.tsx');

    expect(signInPage).toContain('Access to institutional workspaces');
    expect(signInPage).not.toContain('Institutional Authentication Required:');
    expect(ssoModal).toContain('NEXT_PUBLIC_ENABLE_MOCK_SAML');
    expect(settingsPage).not.toContain('Password reset email dispatched.');
    expect(settingsPage).toContain('changePassword');
  });
});
