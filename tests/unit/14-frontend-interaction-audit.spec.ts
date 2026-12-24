import * as fs from 'fs';
import * as path from 'path';
import { resolveApiBase, resolveApiV1Base } from '@/lib/http-client';

describe('Suite 14: Transformation Day 2 Frontend Interaction & API Routing Guards', () => {
  const rootDir = path.resolve(__dirname, '../..');
  const read = (rel: string) => fs.readFileSync(path.join(rootDir, rel), 'utf8');

  it('PaymentCheckoutModal routes billing activation through apiFetch /billing/subscribe with zero fake delay timers', () => {
    const src = read('client/components/billing/PaymentCheckoutModal.tsx');
    expect(src).toContain('apiFetch');
    expect(src).toContain('/billing/subscribe');
    expect(src).toContain('role="alert"');
    expect(src).toContain('role="dialog"');
    expect(src).not.toContain('new Promise((r) => setTimeout');
    expect(src).not.toContain('/api/billing/subscribe');
  });

  it('Eliminates blocking window.alert stubs from Portfolio, Compliance, Workspace, and OpportunityCard', () => {
    const files = [
      'client/app/(protected)/portfolio/page.tsx',
      'client/app/(protected)/compliance/page.tsx',
      'client/app/(protected)/workspace/page.tsx',
      'client/components/OpportunityCard.tsx',
    ];
    for (const f of files) {
      const src = read(f);
      expect(src).not.toMatch(/\balert\(/);
    }
    expect(read('client/app/(protected)/portfolio/page.tsx')).toContain('downloadPortfolioBlob');
    expect(read('client/app/(protected)/portfolio/page.tsx')).toContain('href="/messages"');
    expect(read('client/components/OpportunityCard.tsx')).toContain('/sign-in?redirect=');
  });

  it('Authenticated settings, profile, community, welcome, and sidebar notification calls use apiFetch instead of raw fetch', () => {
    const apiFiles = [
      'client/app/(protected)/settings/page.tsx',
      'client/app/(protected)/profile/page.tsx',
      'client/app/(protected)/community/page.tsx',
      'client/app/welcome/page.tsx',
      'client/components/GlobalSidebar.tsx',
    ];
    for (const f of apiFiles) {
      const src = read(f);
      expect(src).toContain('apiFetch');
      expect(src).not.toMatch(/\bfetch\(/);
    }
  });

  it('Normalizes Render scheme-less host env and enforces deterministic deployment manifests', () => {
    const prevUrl = process.env.NEXT_PUBLIC_API_URL;
    try {
      process.env.NEXT_PUBLIC_API_URL = 'cambium-api-ufj3.onrender.com';
      expect(resolveApiBase()).toBe('https://cambium-api-ufj3.onrender.com/api');
      expect(resolveApiV1Base()).toBe('https://cambium-api-ufj3.onrender.com/api/v1');

      process.env.NEXT_PUBLIC_API_URL = 'localhost:5000';
      expect(resolveApiBase()).toBe('http://localhost:5000/api');
      expect(resolveApiV1Base()).toBe('http://localhost:5000/api/v1');
    } finally {
      if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_API_URL;
      else process.env.NEXT_PUBLIC_API_URL = prevUrl;
    }

    const renderYaml = read('render.yaml');
    expect(renderYaml).toContain('buildCommand: npm ci && npm run build');
    const dockerCompose = read('docker-compose.yml');
    expect(dockerCompose).toContain('http://localhost:5000/health');
  });
});
