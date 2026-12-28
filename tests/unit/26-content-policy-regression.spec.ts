import fs from "fs";
import path from "path";
import sitemap from "@/app/sitemap";
import { TRANSLATIONS, type SupportedLocale } from "@/lib/i18n/translations";

const ROOT = path.resolve(__dirname, "../..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function collectFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "dist") {
        continue;
      }
      results.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

describe("Suite 26: Content Policy & Editorial Regression Guards", () => {
  it("restricts sitemap output strictly to approved P1 public URLs '/' and '/about'", () => {
    const entries = sitemap();
    const paths = entries.map((e) => new URL(e.url).pathname);
    expect(paths).toEqual(["/", "/about"]);
  });

  it("ships existing, non-empty PNG icons referenced by manifest.json", () => {
    const manifest = JSON.parse(read("client/public/manifest.json")) as {
      icons: Array<{ src: string; type?: string; sizes?: string }>;
    };
    const pngIcons = manifest.icons.filter(
      (icon) => icon.type === "image/png" || icon.src.toLowerCase().endsWith(".png")
    );
    expect(pngIcons.length).toBeGreaterThanOrEqual(2);

    for (const icon of pngIcons) {
      const diskPath = path.join(ROOT, "client/public", icon.src.replace(/^\/+/, ""));
      expect(fs.existsSync(diskPath)).toBe(true);
      expect(fs.statSync(diskPath).size).toBeGreaterThan(0);
    }
  });

  it("maintains exact i18n key parity across all 6 locales with zero banned terms", () => {
    const locales: SupportedLocale[] = ["en", "fr", "de", "es", "zh", "ja"];
    expect(Object.keys(TRANSLATIONS).sort()).toEqual([...locales].sort());

    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    expect(enKeys.length).toBeGreaterThan(0);

    const bannedPatterns = [
      /Knowledge Constellation/i,
      /DOM Virtualization Active/i,
      /zero latency/i,
      /Merkle/i,
      /SMART IRB/i,
    ];

    for (const locale of locales) {
      const dict = TRANSLATIONS[locale];
      expect(Object.keys(dict).sort()).toEqual(enKeys);

      for (const [key, value] of Object.entries(dict)) {
        for (const pattern of bannedPatterns) {
          expect({ locale, key, match: pattern.test(value) }).toEqual({
            locale,
            key,
            match: false,
          });
        }
      }
    }
  });

  it("declares explicit robots metadata and omits alternates.canonical on non-root layouts", () => {
    const requiredLayouts = [
      "client/app/pricing/layout.tsx",
      "client/app/about/layout.tsx",
      "client/app/welcome/layout.tsx",
      "client/app/(auth)/verify-otp/layout.tsx",
      "client/app/(protected)/discover/layout.tsx",
      "client/app/(protected)/audit/layout.tsx",
      "client/app/(protected)/billing/layout.tsx",
      "client/app/(protected)/compliance/layout.tsx",
      "client/app/(protected)/messages/layout.tsx",
      "client/app/status/layout.tsx",
    ];
    for (const rel of requiredLayouts) {
      expect(fs.existsSync(path.join(ROOT, rel))).toBe(true);
    }

    const rootLayout = path.join(ROOT, "client/app/layout.tsx");
    const nonRootLayouts = collectFiles(path.join(ROOT, "client/app"), ["layout.tsx"]).filter(
      (f) => f !== rootLayout
    );
    expect(nonRootLayouts.length).toBeGreaterThanOrEqual(requiredLayouts.length);

    const missingRobots: string[] = [];
    const hasCanonical: string[] = [];

    const allowedCanonicalLayouts = new Set(["client/app/about/layout.tsx"]);
    for (const file of nonRootLayouts) {
      const content = fs.readFileSync(file, "utf8");
      const rel = path.relative(ROOT, file).replace(/\\/g, "/");
      if (!/robots\s*:/.test(content)) {
        missingRobots.push(rel);
      }
      if (/canonical\s*:/.test(content) && !allowedCanonicalLayouts.has(rel)) {
        hasCanonical.push(rel);
      }
    }

    expect(missingRobots).toEqual([]);
    expect(hasCanonical).toEqual([]);
  });

  it("prevents banned user-facing claims in client/app and client/components", () => {
    const bannedPatterns = [
      /end-to-end encrypted/i,
      /Merkle Root/i,
      /Air-Gap Checksum/i,
      /VERIFIED BY LLM AUTOCOMPLETE/i,
      /1536d Cosine/i,
      /Sub-20ms LLM/i,
      /calender/i,
    ];

    const files = [
      ...collectFiles(path.join(ROOT, "client/app"), [".ts", ".tsx"]),
      ...collectFiles(path.join(ROOT, "client/components"), [".ts", ".tsx"]),
    ];
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of files) {
      const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
      const rel = path.relative(ROOT, file).replace(/\\/g, "/");
      lines.forEach((line, idx) => {
        for (const pattern of bannedPatterns) {
          if (pattern.test(line)) {
            violations.push(`${rel}:${idx + 1} matched ${pattern.source}`);
          }
        }
      });
    }

    expect(violations).toEqual([]);
  });
});
