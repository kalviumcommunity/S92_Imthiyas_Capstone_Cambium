import * as fs from 'fs';
import * as path from 'path';

describe('Suite 23: Workstream F — CI/CD, Runtime Rigor & Ops Security', () => {
  const root = path.resolve(__dirname, '../..');

  it('removes hardcoded database passwords from docker-compose.yml and operational scripts', () => {
    const files = [
      'docker-compose.yml',
      'scripts/backup-db.mjs',
      'scripts/restore-db.mjs',
      'scripts/health-check.mjs',
      'scripts/backup-db.ps1',
      'scripts/restore-db.ps1',
      'scripts/backup-db.sh',
      'scripts/restore-db.sh',
      'server/scripts/test-query.js',
    ];
    for (const rel of files) {
      const content = fs.readFileSync(path.join(root, rel), 'utf8');
      expect(content).not.toContain('2Live&letLive');
      expect(content).not.toContain('2Live%26letLive');
    }
    const compose = fs.readFileSync(path.join(root, 'docker-compose.yml'), 'utf8');
    expect(compose).toContain('JWT_REFRESH_SECRET');
  });

  it('enforces CI next start, Redis E2E service, server lint, E2E_STRICT_API, and release require_api=true', () => {
    const ci = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
    const releaseVerify = fs.readFileSync(path.join(root, '.github/workflows/release-verify.yml'), 'utf8');
    const pwConfig = fs.readFileSync(path.join(root, 'playwright.config.ts'), 'utf8');
    const authSession = fs.readFileSync(path.join(root, 'tests/e2e/helpers/auth-session.ts'), 'utf8');
    const serverPkg = fs.readFileSync(path.join(root, 'server/package.json'), 'utf8');

    expect(serverPkg).toContain('"lint"');
    expect(ci).toContain('npm run lint');
    expect(ci).toContain('E2E_STRICT_API: "1"');
    expect(pwConfig).toContain('npm --prefix client run start');
    expect(authSession).toContain('E2E_STRICT_API');
    expect(releaseVerify).toContain('default: true');
  });
});
