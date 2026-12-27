import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');
const read = (relPath: string) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

describe('Suite 20: Cambium Search Identity, Indexing Policy & Favicon Architecture', () => {
  it('restricts sitemap.ts exclusively to the canonical homepage URL', () => {
    const sitemap = read('client/app/sitemap.ts');
    expect(sitemap).toContain('`${baseUrl}/`');
    expect(sitemap).not.toContain('/discover');
    expect(sitemap).not.toContain('/opportunities');
    expect(sitemap).not.toContain('/sign-in');
    expect(sitemap).not.toContain('/about');
  });

  it('allows crawling in robots.ts so Googlebot can discover noindex directives on internal routes', () => {
    const robots = read('client/app/robots.ts');
    expect(robots).toContain('allow: "/"');
    expect(robots).toContain('sitemap: `${baseUrl}/sitemap.xml`');
    expect(robots).not.toContain('"/dashboard"');
    expect(robots).not.toContain('"/sign-in"');
  });

  it('defines canonical homepage metadata, WebSite/Organization JSON-LD, and original favicon links in root layout and homepage', () => {
    const layout = read('client/app/layout.tsx');
    const home = read('client/app/page.tsx');
    expect(layout).toContain('Cambium Research — The Research Operating System');
    expect(layout).toContain('Discover scholarly literature, research opportunities, academic connections, and research workflows in one connected environment.');
    expect(layout).not.toContain('canonical: "/"');
    expect(home).toContain('canonical: "/"');
    expect(layout).toContain('index: true');
    expect(layout).toContain('"@type": "WebSite"');
    expect(layout).toContain('"@type": "Organization"');
    expect(layout).toContain('/favicon.ico');
    expect(layout).toContain('/icon.png');
    expect(layout).toContain('/apple-icon.png');
  });

  it('enforces X-Robots-Tag noindex on Vercel previews and non-homepage routes via proxy and route layouts', () => {
    const middleware = read('client/proxy.ts');
    const protectedLayout = read('client/app/(protected)/layout.tsx');
    const authLayout = read('client/app/(auth)/layout.tsx');

    expect(middleware).toContain('VERCEL_ENV === "preview"');
    expect(middleware).toContain('noindex, nofollow');
    expect(middleware).toContain('noindex, follow');
    expect(protectedLayout).toContain('index: false');
    expect(authLayout).toContain('index: false');
  });

  it('ships valid original Cambium favicon files generated from the master emblem', () => {
    const files = [
      'client/app/favicon.ico',
      'client/app/icon.png',
      'client/app/apple-icon.png',
      'client/public/public_logo/cambium-icon-48.png',
      'client/public/public_logo/cambium-icon-192.png',
    ];
    for (const rel of files) {
      const fullPath = path.join(ROOT, rel);
      expect(fs.existsSync(fullPath)).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(500);
    }
  });
});
