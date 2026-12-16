import * as fs from 'fs';
import * as path from 'path';

describe('Suite 22: Workstream E — Dead Code Removal, A11y & Error Telemetry', () => {
  const clientRoot = path.resolve(__dirname, '../../client');

  it('removes the 10 verified-unused landing components and 2 orphan loading.tsx files', () => {
    const removedComponents = [
      'components/landing/BottomCta.tsx',
      'components/landing/FeaturesSection1.tsx',
      'components/landing/FeaturesSection2.tsx',
      'components/landing/FeaturesSection3.tsx',
      'components/landing/FeatureZigZag.tsx',
      'components/landing/HeroSection.tsx',
      'components/landing/LandingNav.tsx',
      'components/landing/LifecycleStepper.tsx',
      'components/landing/ProblemSolutionSection.tsx',
      'components/landing/TargetAudienceSection.tsx',
      'app/dashboard/loading.tsx',
      'app/changelog/loading.tsx',
    ];
    for (const rel of removedComponents) {
      expect(fs.existsSync(path.join(clientRoot, rel))).toBe(false);
    }
  });

  it('GlobalSidebar.tsx uses React state fallback instead of innerText DOM mutation', () => {
    const sidebar = fs.readFileSync(path.join(clientRoot, 'components/GlobalSidebar.tsx'), 'utf8');
    expect(sidebar).not.toContain('innerText = initials');
    expect(sidebar).toContain('avatarError');
  });

  it('billing/page.tsx wraps invoice table in horizontal scroll container for mobile viewports', () => {
    const billing = fs.readFileSync(path.join(clientRoot, 'app/(protected)/billing/page.tsx'), 'utf8');
    expect(billing).toContain('overflow-x-auto');
    expect(billing).toContain('min-w-[640px]');
  });

  it('error.tsx and not-found.tsx respect prefers-reduced-motion and error.tsx calls reportClientError', () => {
    const errPage = fs.readFileSync(path.join(clientRoot, 'app/error.tsx'), 'utf8');
    const notFound = fs.readFileSync(path.join(clientRoot, 'app/not-found.tsx'), 'utf8');
    expect(errPage).toContain('prefers-reduced-motion: reduce');
    expect(errPage).toContain('reportClientError');
    expect(notFound).toContain('prefers-reduced-motion: reduce');
  });
});
