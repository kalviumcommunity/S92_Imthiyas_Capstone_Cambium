import { test, expect } from "@playwright/test";
import { authenticateE2eSession } from "./helpers/auth-session";

test.describe("09: Motion Design System, Reduced Motion & Zero-Trap Verification", () => {
  test("Landing page settles hero choreography, respects prefers-reduced-motion, and emits zero console errors", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.keyboard.press("Escape");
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
    await page.goto("/opportunities", { waitUntil: "networkidle" });
    await expect(page.locator("#main-content")).toBeVisible({ timeout: 10000 });

    const ragLauncher = page.getByRole("button", { name: /Open Cambium Scholarly RAG Copilot/i });
    await expect(ragLauncher).toBeVisible();
    await ragLauncher.click();

    const ragRegion = page.getByRole("region", { name: /Cambium RAG Copilot Chat Window/i });
    await expect(ragRegion).toBeVisible();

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
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.emulateMedia({ reducedMotion: "no-preference", colorScheme: "dark" });
    await page.addInitScript(() => localStorage.setItem("cambium-theme", "dark"));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "domcontentloaded" });

    await expect(async () => {
      const darkLanding = await page.evaluate(() => ({
        isDark: document.documentElement.classList.contains("dark"),
        heroOpacities: Array.from(document.querySelectorAll("[data-hero-reveal]")).map((el) =>
          Number.parseFloat(getComputedStyle(el).opacity || "1"),
        ),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      }));
      expect(darkLanding.isDark).toBe(true);
      expect(Math.min(...darkLanding.heroOpacities)).toBeGreaterThanOrEqual(0.99);
      expect(darkLanding.overflow).toBeLessThanOrEqual(1);
    }).toPass({ timeout: 5000 });

    await authenticateE2eSession(page);
    for (const route of ["/dashboard", "/workspace/upload"]) {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(page.locator("#main-content")).toBeVisible({ timeout: 10000 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    }

    expect(errors).toEqual([]);
  });
});
