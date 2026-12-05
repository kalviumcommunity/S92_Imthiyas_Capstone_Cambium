import { test, expect } from "@playwright/test";

const VIEWPORTS = [
  { name: "small-mobile-320", width: 320, height: 568 },
  { name: "standard-mobile-375", width: 375, height: 812 },
  { name: "large-mobile-430", width: 430, height: 932 },
  { name: "small-tablet-768", width: 768, height: 1024 },
  { name: "large-tablet-1024", width: 1024, height: 1366 },
  { name: "laptop-1366", width: 1366, height: 768 },
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "large-desktop-1920", width: 1920, height: 1080 },
];

test.describe("08: Responsive Engineering — Mobile, Tablet & Desktop Viewports", () => {
  for (const vp of VIEWPORTS) {
    test(`landing page avoids horizontal overflow at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);

      const metrics = await page.evaluate(() => {
        const vw = window.innerWidth;
        const docScrollW = document.documentElement.scrollWidth;
        const sections = ["#hero", "#identity", "#community", "#opportunities", "#research", "#collaboration", "#intelligence-showcase", "#portfolio-showcase"];
        const sectionOverflows = sections
          .map((sel) => {
            const el = document.querySelector(sel);
            if (!el) return null;
            const rect = el.getBoundingClientRect();
            return { sel, right: Math.round(rect.right), overflow: Math.round(rect.right - vw) };
          })
          .filter((x) => x && x.overflow > 1);
        return { vw, docScrollW, sectionOverflows };
      });

      expect(metrics.docScrollW).toBeLessThanOrEqual(metrics.vw + 1);
      expect(metrics.sectionOverflows).toEqual([]);
    });
  }

  test("sign-in page renders cleanly without horizontal overflow on 320px mobile", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/sign-in", { waitUntil: "domcontentloaded" });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
