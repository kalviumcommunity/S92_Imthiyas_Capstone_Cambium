import { test, expect } from "@playwright/test";
import { authenticateE2eSession } from "./helpers/auth-session";

test.describe("04: Constellation Graph Physics & Academic Citation Export", () => {
  test("should render the 2D Constellation Knowledge Graph with controls", async ({ page }) => {
    await authenticateE2eSession(page);
    await page.goto("/graph");
    await page.waitForLoadState("domcontentloaded");

    // Verify title and navigation
    await expect(page).toHaveURL(/.*graph/);

    // Verify filter or category buttons exist
    const structuralHolesBtn = page.locator("button:has-text('Structural Holes')").first();
    await expect(structuralHolesBtn).toBeVisible({ timeout: 10000 });

    // Verify graph workspace is rendered
    const graphWorkspace = page.locator("canvas, div.w-full.h-full").first();
    await expect(graphWorkspace).toBeVisible();

    // Toggle structural holes filter
    await structuralHolesBtn.click();
    await page.waitForTimeout(300);
    await structuralHolesBtn.click();
  });

  test("should open Academic Citation Export Modal and support BibTeX/APA/IEEE", async ({ page }) => {
    await authenticateE2eSession(page);
    await page.goto("/opportunities");
    await page.waitForLoadState("domcontentloaded");

    // Click "View opportunity" / "View details" inside the first opportunity card to open the detail panel
    const firstOppCard = page.locator("article").first();
    await expect(firstOppCard).toBeVisible({ timeout: 10000 });

    // Dismiss privacy banner once hydrated so fixed bottom bar does not intercept slide-over actions
    const cookieReject = page.getByRole("button", { name: /Essential Only/i });
    await cookieReject.click({ timeout: 3000 }).catch(() => {});

    const viewBtn = firstOppCard.getByRole("button", { name: /View opportunity|View details/i }).first();
    await expect(viewBtn).toBeVisible({ timeout: 5000 });
    await viewBtn.click();

    // Locate Cite button in slide-over panel
    const detailDialog = page.getByRole("dialog").first();
    await expect(detailDialog).toBeVisible({ timeout: 5000 });
    const citeBtn = detailDialog.getByRole("button", { name: /^Cite$/i });
    await expect(citeBtn).toBeVisible({ timeout: 10000 });
    await citeBtn.click();

    // Verify Citation Modal is visible with accessible dialog semantics
    const modal = page.getByRole("dialog", { name: /Export Academic Citation/i });
    await expect(modal).toBeVisible({ timeout: 5000 });

    // Verify BibTeX tab & snippet
    const bibtexTab = modal.getByRole("button", { name: /BibTeX/i });
    await expect(bibtexTab).toBeVisible();
    await expect(modal.getByText("@misc{").first()).toBeVisible();

    // Switch to APA 7th tab
    const apaTab = modal.getByRole("button", { name: /APA 7th/i });
    await expect(apaTab).toBeVisible();
    await apaTab.click();
    await expect(modal.locator("pre code")).toContainText("Cambium Research Platform");

    // Switch to IEEE tab
    const ieeeTab = modal.getByRole("button", { name: /IEEE/i });
    await expect(ieeeTab).toBeVisible();
    await ieeeTab.click();
    await expect(modal.locator("pre code")).toContainText("[1]");

    // Verify copy button exists
    await expect(modal.getByRole("button", { name: /Copy Citation/i })).toBeVisible();

    // Close modal
    const closeBtn = modal.getByRole("button", { name: /Close modal/i });
    await expect(closeBtn).toBeVisible();
    await closeBtn.click();
    await expect(modal).toBeHidden();
  });
});
