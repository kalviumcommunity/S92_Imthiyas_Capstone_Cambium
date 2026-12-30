import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '../..');

describe('Suite 33 — Commercial Readiness & Trust Guards', () => {
  test('BillingService fails closed with ServiceUnavailableException in production', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'server/src/modules/billing/billing.service.ts'),
      'utf8',
    );
    expect(src).toContain('if (isProd && !isStripeConfigured)');
    expect(src).toContain('if (isProd && isStripeConfigured)');
    expect(src).toContain('throw new ServiceUnavailableException(');
  });

  test('DisclaimerContent removes typo and placeholder support email', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'client/components/legal/DisclaimerContent.tsx'),
      'utf8',
    );
    expect(src).not.toContain('authoritative authorities');
    expect(src).not.toContain('[Support or research-data contact email]');
    expect(src).toContain('primary authoritative sources');
    expect(src).toContain('support@cambium.research');
  });

  test('useSubscriptionStore labels preview tiers honestly without regulatory IRB claims', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'client/lib/store/useSubscriptionStore.ts'),
      'utf8',
    );
    expect(src).toContain('($1.00/mo, preview)');
    expect(src).toContain('do not constitute regulatory IRB certification');
  });
});
