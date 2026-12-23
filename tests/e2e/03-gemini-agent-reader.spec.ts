import { test, expect } from "@playwright/test";
import { authenticateE2eSession } from "./helpers/auth-session";

test.describe("03: Gemini Agentic RAG Assistant & Auditor Personas", () => {
  test.beforeEach(async ({ page }) => {
    page.on("pageerror", (err) => console.log(">>> BROWSER PAGE ERROR:", err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") console.log(">>> BROWSER CONSOLE ERROR:", msg.text());
    });
    await authenticateE2eSession(page);
    await page.goto("/agent-reader", { waitUntil: "domcontentloaded" });
  });

  test("should render the Agentic Reader desk and agent auditor personas", async ({ page }) => {
    // Verify auditor personas are displayed
    await expect(page.locator("button:has-text('Methodology Auditor')")).toBeVisible();
    await expect(page.locator("button:has-text('Statistical Rigor')")).toBeVisible();
    await expect(page.locator("button:has-text('Reproducibility Engine')")).toBeVisible();

    // Verify initial grounded message from agent exists
    const agentMsg = page.getByText(/Neuro-Symbolic Deductive Inference/i).first();
    await expect(agentMsg).toBeVisible();
  });

  test("should switch active auditor persona", async ({ page }) => {
    const statsBtn = page.locator("button[data-testid='persona-Statistical Rigor'], button:has-text('Statistical Rigor')").first();
    await expect(statsBtn).toBeVisible({ timeout: 10000 });
    const textarea = page.locator("textarea").first();
    await expect(textarea).toBeVisible({ timeout: 10000 });

    // Use toPass to handle client hydration timing gracefully
    await expect(async () => {
      await statsBtn.click();
      await expect(textarea).toHaveAttribute("placeholder", /Statistical Rigor/i, { timeout: 2000 });
    }).toPass({ timeout: 10000 });

    // Switch to Reproducibility Engine
    const reproBtn = page.locator("button[data-testid='persona-Reproducibility Engine'], button:has-text('Reproducibility Engine')").first();
    await expect(async () => {
      await reproBtn.click();
      await expect(textarea).toHaveAttribute("placeholder", /Reproducibility Engine/i, { timeout: 2000 });
    }).toPass({ timeout: 10000 });
  });

  test("should populate query using quick prompt pills and send message", async ({ page }) => {
    const pill = page.locator("button:has-text('Audit p-hacking risks')").first();
    await expect(pill).toBeVisible({ timeout: 10000 });
    const textarea = page.locator("textarea").first();
    await expect(textarea).toBeVisible({ timeout: 10000 });

    // Retry click briefly in case client hydration completes just after domcontentloaded
    await expect(async () => {
      await pill.click();
      await expect(textarea).toHaveValue("Audit p-hacking risks", { timeout: 2000 });
    }).toPass({ timeout: 10000 });

    await textarea.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Audit p-hacking risks").first()).toBeVisible({ timeout: 10000 });
  });
});
