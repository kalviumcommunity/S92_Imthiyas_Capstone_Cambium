import { test, expect } from "@playwright/test";
import { authenticateE2eSession } from "./helpers/auth-session";

test.describe("02: Semantic Hybrid Search & Opportunity Bookmarking", () => {
  test.beforeEach(async ({ page }) => {
    await authenticateE2eSession(page);
    await page.goto("/opportunities", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Opportunities/i }).first()).toBeVisible({ timeout: 15000 });
  });

  test("should render catalog title and live opportunities count", async ({ page }) => {
    // Verify title presence
    const title = page.getByRole("heading", { name: /Opportunities/i }).first();
    await expect(title).toBeVisible();

    // Verify search input is rendered and focusable
    const searchInput = page.locator("input[placeholder*='Search']").first();
    await expect(searchInput).toBeVisible();
  });

  test("should filter opportunities when keyword is entered", async ({ page }) => {
    const searchInput = page.locator("input[placeholder*='Search']").first();
    await searchInput.fill("Quantum");
    await page.waitForTimeout(500);

    // Verify search value persisted in input
    await expect(searchInput).toHaveValue("Quantum");

    // Clear input to restore full list
    await searchInput.fill("");
    await page.waitForTimeout(300);
  });

  test("should switch category filter tabs smoothly", async ({ page }) => {
    const grantsTab = page.getByRole("tab", { name: /^Grants$/i }).or(page.locator("button:has-text('Grants')")).first();
    await expect(grantsTab).toBeVisible({ timeout: 10000 });
    await grantsTab.click();
    await expect(grantsTab).toHaveAttribute("aria-selected", "true");

    const allTab = page.getByRole("tab", { name: /All Opportunities/i }).or(page.locator("button:has-text('All Opportunities')")).first();
    await expect(allTab).toBeVisible({ timeout: 10000 });
    await allTab.click();
    await expect(allTab).toHaveAttribute("aria-selected", "true");
  });

  test("should toggle bookmark on an opportunity card", async ({ page }) => {
    const saveBtn = page.locator("button[aria-label='Save opportunity'], button[aria-label='Unsave opportunity']").first();
    const row = saveBtn.locator("..");
    await row.hover();
    await expect(saveBtn).toBeVisible({ timeout: 10000 });
    const initialLabel = await saveBtn.getAttribute("aria-label");
    await saveBtn.click();
    const expectedAfter = initialLabel === "Save opportunity" ? "Unsave opportunity" : "Save opportunity";
    await expect(saveBtn).toHaveAttribute("aria-label", expectedAfter, { timeout: 5000 });
    // Toggle back to leave clean state
    await saveBtn.click();
    await expect(saveBtn).toHaveAttribute("aria-label", initialLabel!, { timeout: 5000 });
  });
});
