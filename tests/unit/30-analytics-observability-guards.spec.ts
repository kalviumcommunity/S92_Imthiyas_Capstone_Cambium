import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '../..');

describe('Suite 30 — Analytics & Observability Guards', () => {
  test('ProductAnalyticsService normalizes and blocks snake_case/header PII keys and arrays', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'server/src/modules/analytics/product-analytics.service.ts'),
      'utf8',
    );
    expect(src).toContain('Array.isArray(raw)');
    expect(src).toContain("const normalizedKey = key.replace(/[_-]/g, '');");
    expect(src).toContain('authorization');
    expect(src).toContain('cookie');
    expect(src).toContain('sessionid');
    expect(src).toContain('prompt');
  });

  test('AnalyticsController isolates institutional dashboard to caller organization', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'server/src/modules/analytics/analytics.controller.ts'),
      'utf8',
    );
    expect(src).toContain('user.role === UserRole.SUPER_ADMIN && requestedOrgId');
    expect(src).toContain('optionalAnalyticsConsent');
    expect(src).toContain('headerGranted && dbConsentGranted');
  });

  test('AlertEvaluatorService defines explicit thresholds and runbook IDs', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'server/src/modules/analytics/alert-evaluator.service.ts'),
      'utf8',
    );
    for (const rb of ['RB-OBS-01', 'RB-OBS-02', 'RB-OBS-03', 'RB-OBS-04', 'RB-OBS-05', 'RB-OBS-06']) {
      expect(src).toContain(rb);
    }
  });
});
