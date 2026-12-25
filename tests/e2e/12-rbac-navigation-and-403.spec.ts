import { test, expect } from "@playwright/test";
import { authenticateE2eSession } from "./helpers/auth-session";

test.describe("12: Role-Scoped Navigation, Direct-URL /403 Guard & Legacy Route Consolidation", () => {
  test("Researcher role hides admin nav entries and redirects unauthorized direct URLs to /403", async ({
    page,
  }) => {
    await authenticateE2eSession(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    const sidebar = page.getByRole("navigation", { name: "Primary sidebar navigation" });
    await expect(sidebar).toBeVisible({ timeout: 15000 });
    await expect(sidebar.getByRole("link", { name: "Dashboard" })).toBeVisible();
    await expect(sidebar.getByRole("link", { name: "Security & Audit" })).toHaveCount(0);
    await expect(sidebar.getByRole("link", { name: "Observability" })).toHaveCount(0);

    // Direct entry to restricted /observability redirects cleanly to /403
    await page.goto("/observability", { waitUntil: "load" });
    await expect(page).toHaveURL(/\/403/, { timeout: 10000 });
  });

  test("Legacy /auth route consolidates cleanly to canonical /sign-in", async ({ page }) => {
    await page.goto("/auth", { waitUntil: "load" });
    await expect(page).toHaveURL(/\/sign-in/, { timeout: 10000 });
  });
});
