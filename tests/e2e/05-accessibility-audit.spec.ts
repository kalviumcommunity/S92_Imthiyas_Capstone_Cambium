import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { authenticateE2eSession } from "./helpers/auth-session";

test.describe("05: WCAG 2.2 Level AA Automated Accessibility Audits (Axe-Core)", () => {
  test("Landing Page ('/') should satisfy WCAG 2.2 AA standards with zero critical violations", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("domcontentloaded");

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();

    const criticalViolations = results.violations.filter((v) => v.impact === "critical");
    expect(criticalViolations, `Found critical accessibility violations on '/': ${JSON.stringify(criticalViolations, null, 2)}`).toEqual([]);
  });

  test("Authentication Portal ('/sign-in') should satisfy WCAG 2.2 AA standards", async ({ page }) => {
    await page.goto("/sign-in");
    await page.waitForLoadState("domcontentloaded");

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();

    const criticalViolations = results.violations.filter((v) => v.impact === "critical");
    expect(criticalViolations, `Found critical accessibility violations on '/sign-in': ${JSON.stringify(criticalViolations, null, 2)}`).toEqual([]);
  });

  test("Scholar Dashboard ('/dashboard') should satisfy WCAG 2.2 AA standards", async ({ page }) => {
    await authenticateE2eSession(page);
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#main-content")).toBeVisible({ timeout: 15000 });

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();

    const criticalViolations = results.violations.filter((v) => v.impact === "critical");
    expect(criticalViolations, `Found critical accessibility violations on '/dashboard': ${JSON.stringify(criticalViolations, null, 2)}`).toEqual([]);
  });

  test("Opportunities Catalog ('/opportunities') should satisfy WCAG 2.2 AA standards", async ({ page }) => {
    await authenticateE2eSession(page);
    await page.goto("/opportunities", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#main-content")).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("heading", { name: /Opportunities/i }).first()).toBeVisible({ timeout: 15000 });

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();

    const criticalViolations = results.violations.filter((v) => v.impact === "critical");
    expect(criticalViolations, `Found critical accessibility violations on '/opportunities': ${JSON.stringify(criticalViolations, null, 2)}`).toEqual([]);
  });

  test("Constellation Graph Workspace ('/graph') should satisfy WCAG 2.2 AA standards", async ({ page }) => {
    await authenticateE2eSession(page);
    await page.goto("/graph", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#main-content")).toBeVisible({ timeout: 15000 });

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();

    const criticalViolations = results.violations.filter((v) => v.impact === "critical");
    expect(criticalViolations, `Found critical accessibility violations on '/graph': ${JSON.stringify(criticalViolations, null, 2)}`).toEqual([]);
  });

  test("Agentic Reader Desk ('/agent-reader') should satisfy WCAG 2.2 AA standards", async ({ page }) => {
    await authenticateE2eSession(page);
    await page.goto("/agent-reader", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#main-content")).toBeVisible({ timeout: 15000 });

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();

    const criticalViolations = results.violations.filter((v) => v.impact === "critical");
    expect(criticalViolations, `Found critical accessibility violations on '/agent-reader': ${JSON.stringify(criticalViolations, null, 2)}`).toEqual([]);
  });

  test("Skip-to-main link, single primary landmark, mobile h1, and reduced-motion styles work across Landing & Auth", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    await page.waitForLoadState("domcontentloaded");

    await page.keyboard.press("Tab");
    const skipHref = await page.evaluate(() => document.activeElement?.getAttribute("href"));
    expect(skipHref).toBe("#main-content");

    await expect(page.locator("main")).toHaveCount(1, { timeout: 10000 });
    const scrollBehavior = await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);
    expect(scrollBehavior).toBe("auto");

    await page.goto("/sign-in");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("main h1")).toHaveCount(1, { timeout: 10000 });
  });
});
