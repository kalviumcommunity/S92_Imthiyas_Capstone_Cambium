import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');
const read = (relPath: string) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

describe('Suite 20: Cambium Search Identity, Indexing Policy & Favicon Architecture', () => {
  it('restricts sitemap.ts strictly to approved P1 public pages with stable lastModified', () => {
    const sitemap = read('client/app/sitemap.ts');
    expect(sitemap).toContain('url: baseUrl');
    expect(sitemap).toContain('`${baseUrl}/about`');
    expect(sitemap).toContain('SITE_LAST_MODIFIED');
    expect(sitemap).not.toContain('lastModified: new Date()');
    expect(sitemap).not.toContain('/discover');
    expect(sitemap).not.toContain('/opportunities');
    expect(sitemap).not.toContain('/sign-in');
    expect(sitemap).not.toContain('/pricing');
  });

  it('allows crawling of rendering assets and avoids blocking /_next/ in robots.ts', () => {
    const robots = read('client/app/robots.ts');
    expect(robots).toContain('allow: "/"');
    expect(robots).toContain('sitemap: `${baseUrl}/sitemap.xml`');
    expect(robots).not.toContain('"/_next/"');
    expect(robots).not.toContain('"/dashboard"');
    expect(robots).not.toContain('"/sign-in"');
  });

  it('scopes WebSite/Organization JSON-LD to homepage and sets normalized canonical URLs', () => {
    const layout = read('client/app/layout.tsx');
    const home = read('client/app/page.tsx');
    const aboutLayout = read('client/app/about/layout.tsx');

    expect(layout).toContain('Cambium Research — The Research Operating System');
    expect(layout).toContain('Discover scholarly literature, research opportunities, academic connections, and research workflows in one connected environment.');
    expect(layout).not.toContain('canonical: "/"');
    expect(layout).not.toContain('application/ld+json');
    expect(home).toContain('canonical: siteUrl');
    expect(home).toContain('"@type": "WebSite"');
    expect(home).toContain('"@type": "Organization"');
    expect(aboutLayout).toContain('canonical: "/about"');
    expect(aboutLayout).toContain('index: true');
    expect(layout).toContain('/favicon.ico');
    expect(layout).toContain('/icon.png');
    expect(layout).toContain('/apple-icon.png');
  });

  it('enforces X-Robots-Tag indexing allowlist and consistent nofollow on auth routes via proxy', () => {
    const middleware = read('client/proxy.ts');
    const protectedLayout = read('client/app/(protected)/layout.tsx');
    const authLayout = read('client/app/(auth)/layout.tsx');

    expect(middleware).toContain('INDEXABLE_PUBLIC_PATHS = new Set(["/", "/about"])');
    expect(middleware).toContain('"/sign-in"');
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
