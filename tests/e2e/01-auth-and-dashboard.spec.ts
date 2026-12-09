import { test, expect } from "@playwright/test";
import { authenticateE2eSession, E2E_USER, getOrProvisionE2eSession } from "./helpers/auth-session";

test.describe("01: Researcher Auth & Dashboard Navigation", () => {
  test("should display Living Materials landing page with brand assets", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/CAMBIUM/i);

    // Verify main branding & navigation
    const cambiumText = page.locator("text=CAMBIUM").first();
    await expect(cambiumText).toBeVisible();

    // Verify hero call to action
    const exploreBtn = page.locator("a[href*='/sign-in'], a[href*='/dashboard']").first();
    await expect(exploreBtn).toBeVisible();
  });

  test("should authenticate scholar and navigate to /dashboard", async ({ page }) => {
    const session = await getOrProvisionE2eSession();
    if (session.mode === "live_api") {
      await page.goto("/sign-in");
      await expect(page.getByRole("heading", { name: /Sign in/i }).first()).toBeVisible();
      await page.fill("input[type='email']", E2E_USER.email);
      await page.fill("input[type='password']", E2E_USER.password);
      await page.click("button[type='submit']");
      await expect(page).toHaveURL(/.*dashboard/, { timeout: 10000 });
    } else {
      await authenticateE2eSession(page);
      await page.goto("/dashboard");
    }

    await expect(page).toHaveURL(/.*dashboard/);

    // Verify top sidebar navigation item is explicitly labeled "Dashboard"
    const dashboardNav = page.locator("aside nav a[href='/dashboard']").first();
    await expect(dashboardNav).toBeVisible({ timeout: 10000 });
    await expect(dashboardNav).toHaveAttribute("title", /Dashboard/i);

    // Verify greeting is rendered
    await expect(page.locator("text=Good").first()).toBeVisible();
  });

  test("should open global command palette via search trigger", async ({ page }) => {
    await authenticateE2eSession(page);
    await page.goto("/dashboard");

    // Click global command palette search trigger
    const searchTrigger = page.locator("button:has-text('Search Cambium'), aside button:has(svg.lucide-search)").first();
    await expect(searchTrigger).toBeVisible({ timeout: 10000 });
    await searchTrigger.click();

    // Verify Command Palette modal appears
    const paletteInput = page.locator("input[placeholder*='Search'], input[placeholder*='Type a command']").first();
    await expect(paletteInput).toBeVisible({ timeout: 5000 });

    // Press Escape to dismiss
    await page.keyboard.press("Escape");
  });
});
