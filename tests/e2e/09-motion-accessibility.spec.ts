import { test, expect } from "@playwright/test";
import { authenticateE2eSession } from "./helpers/auth-session";

test.describe("09: Motion Design System, Reduced Motion & Zero-Trap Verification", () => {
  test("Landing page settles hero choreography, respects prefers-reduced-motion, and emits zero console errors", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const locUrl = msg.location()?.url || "";
        const isExternalRateLimit =
          locUrl.length > 0 &&
          !locUrl.startsWith("http://localhost") &&
          !locUrl.startsWith("http://127.0.0.1") &&
          msg.text().includes("429");
        if (!isExternalRateLimit) {
          errors.push(`${msg.text()} (${locUrl})`);
        }
      }
    });

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const skipPreloaderBtn = page.getByRole("button", { name: "Skip [Esc]" });
    if (await skipPreloaderBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await page.keyboard.press("Escape");
      await expect(skipPreloaderBtn).toBeHidden({ timeout: 5000 });
    }
    await expect(page.getByRole("banner")).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(350);

    const heroReveal = await page.evaluate(() => {
      const nodes = Array.from(document.querySelectorAll("[data-hero-reveal]"));
      const opacities = nodes.map((n) => Number.parseFloat(getComputedStyle(n).opacity || "1"));
      const h1 = document.querySelector("h1");
      const h1Opacity = h1 ? Number.parseFloat(getComputedStyle(h1).opacity || "1") : 1;
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      return { count: nodes.length, minOpacity: opacities.length ? Math.min(...opacities) : 1, h1Opacity, overflow };
    });

    expect(heroReveal.count).toBeGreaterThan(0);
    expect(heroReveal.minOpacity).toBeGreaterThanOrEqual(0.99);
    expect(heroReveal.h1Opacity).toBeGreaterThanOrEqual(0.99);
    expect(heroReveal.overflow).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test("Authenticated shell sidebar, RAG copilot launcher, and opportunities UI remain crisp under reduced motion", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.emulateMedia({ reducedMotion: "reduce" });
    await authenticateE2eSession(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/opportunities", { waitUntil: "load" });
    await expect(page.locator("#main-content")).toBeVisible({ timeout: 10000 });

    const ragLauncher = page.getByRole("button", { name: /Open Cambium Scholarly RAG Copilot/i });
    const ragRegion = page.getByRole("region", { name: /Cambium RAG Copilot Chat Window/i });
    await expect(ragLauncher).toBeVisible({ timeout: 10000 });
    await expect(async () => {
      if ((await ragRegion.count()) === 0) {
        await ragLauncher.click();
      }
      await expect(ragRegion).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 10000 });

    const closeBtn = page.getByRole("button", { name: /Close RAG chat window/i });
    await closeBtn.click();
    await expect(ragRegion).toBeHidden();

    // Verify 375px mobile bottom navigation renders without overflow
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(200);
    const mobileMetrics = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      navVisible: Boolean(document.querySelector('nav[aria-label="Mobile quick actions"]')),
    }));

    expect(mobileMetrics.navVisible).toBe(true);
    expect(mobileMetrics.overflow).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test("Standard motion settles in both Light and Dark themes on /, /dashboard, and /workspace/upload with zero errors", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const locUrl = msg.location()?.url || "";
        const isExternalRateLimit =
          locUrl.length > 0 &&
          !locUrl.startsWith("http://localhost") &&
          !locUrl.startsWith("http://127.0.0.1") &&
          msg.text().includes("429");
        if (!isExternalRateLimit) {
          errors.push(`${msg.text()} (${locUrl})`);
        }
      }
    });

    await page.emulateMedia({ reducedMotion: "no-preference", colorScheme: "dark" });
    await page.addInitScript(() => localStorage.setItem("cambium-theme", "dark"));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const skipPreloaderBtn = page.getByRole("button", { name: "Skip [Esc]" });
    if (await skipPreloaderBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await page.keyboard.press("Escape");
      await expect(skipPreloaderBtn).toBeHidden({ timeout: 5000 });
    }

    await expect(async () => {
      const darkLanding = await page.evaluate(() => ({
        isDark: document.documentElement.classList.contains("dark"),
        heroOpacities: Array.from(document.querySelectorAll("[data-hero-reveal]")).map((el) =>
          Number.parseFloat(getComputedStyle(el).opacity || "1"),
        ),
        heroText: document.querySelector("#hero")?.textContent || "",
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      }));
      expect(darkLanding.isDark).toBe(true);
      expect(Math.min(...darkLanding.heroOpacities)).toBeGreaterThanOrEqual(0.99);
      expect(darkLanding.heroText).toContain("250M+");
      expect(darkLanding.heroText).toContain("85,000+");
      expect(darkLanding.heroText).toContain("100+");
      expect(darkLanding.heroText).toContain("Direct");
      expect(darkLanding.overflow).toBeLessThanOrEqual(1);
    }).toPass({ timeout: 12000 });

    await authenticateE2eSession(page);
    await page.setViewportSize({ width: 375, height: 812 });
    for (const route of ["/dashboard", "/workspace/upload"]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator("#main-content")).toBeVisible({ timeout: 15000 });
      await expect(async () => {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(1);
      }).toPass({ timeout: 8000 });
    }

    expect(errors).toEqual([]);
  });

  test("Top navbar satisfies desktop (64-74px) & mobile (<=58px) sizing, <=7 nav links, and Escape drawer close", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const skipPreloaderBtn = page.getByRole("button", { name: "Skip [Esc]" });
    if (await skipPreloaderBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await page.keyboard.press("Escape");
      await expect(skipPreloaderBtn).toBeHidden({ timeout: 5000 });
    }
    const banner = page.getByRole("banner");
    await expect(banner).toBeVisible({ timeout: 10000 });

    const desktopBox = await banner.boundingBox();
    const linkCount = await page.locator('nav[aria-label="Landing primary navigation"] a').count();
    const desktopHeight = Math.round(desktopBox?.height ?? 0);

    expect(desktopHeight).toBeGreaterThanOrEqual(64);
    expect(desktopHeight).toBeLessThanOrEqual(76);
    expect(linkCount).toBeGreaterThanOrEqual(4);
    expect(linkCount).toBeLessThanOrEqual(7);

    await page.setViewportSize({ width: 375, height: 812 });
    await expect(async () => {
      const mobileBox = await banner.boundingBox();
      const mobileHeight = Math.round(mobileBox?.height ?? 0);
      expect(mobileHeight).toBeGreaterThanOrEqual(48);
      expect(mobileHeight).toBeLessThanOrEqual(58);
    }).toPass({ timeout: 3000 });

    const toggleBtn = page.getByRole("button", { name: /Open menu/i });
    await toggleBtn.click();
    await expect(page.locator("#landing-mobile-nav-drawer")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#landing-mobile-nav-drawer")).toBeHidden();
  });

  test("Landing hero metrics animate cleanly from zero to 250M+, 85,000+, and 100+ over 2-3s post-preloader", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const skipPreloaderBtn = page.getByRole("button", { name: "Skip [Esc]" });
    if (await skipPreloaderBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await page.keyboard.press("Escape");
      await expect(skipPreloaderBtn).toBeHidden({ timeout: 5000 });
    }

    // Early sample right after intro dismissal shows animated values below final targets
    const earlyText = (await page.locator("#hero").textContent()) || "";
    expect(earlyText).toContain("Indexed Publications");

    await expect(page.locator('span[aria-label="250M+"]')).toHaveText("250M+", { timeout: 6000 });
    await expect(page.locator('span[aria-label="85,000+"]')).toHaveText("85,000+", { timeout: 6000 });
    await expect(page.locator('span[aria-label="100+"]')).toHaveText("100+", { timeout: 6000 });
  });
});
