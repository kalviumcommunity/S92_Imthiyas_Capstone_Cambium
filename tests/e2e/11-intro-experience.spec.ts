import { test, expect } from "@playwright/test";

test.describe("11: Signature Intro Experience, Persistence & Smooth Handoff", () => {
  test("First visit plays truthful 5-stage intro (~1.9s) with zero fake telemetry, settles into Hero, and skips on intra-session reload", async ({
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

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const dialog = page.getByRole("dialog", { name: "Cambium Research opening sequence" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("CAMBIUM RESEARCH · WORKSPACE");
    await expect(dialog).toContainText("CAMBIUM");
    await expect(dialog).toContainText("RESEARCH");
    await expect(dialog).toContainText("The Research Operating System.");
    await expect(dialog).not.toContainText("Kernel 2.4");
    await expect(dialog).not.toContainText("INDEXING RESEARCH TOPICS");

    // Single primary <h1> landmark discipline (Hero owns <h1>)
    expect(await page.locator("h1").count()).toBe(1);

    // Wait for natural intro completion (~1.85s + ~0.26s fade)
    await expect(dialog).toBeHidden({ timeout: 5000 });
    await expect(page.locator("#hero h1")).toBeVisible();

    // Return / reload within same session skips intro immediately via sessionStorage
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(250);
    await expect(dialog).toBeHidden();

    expect(errors).toEqual([]);
  });

  test("Replay query re-triggers intro and Skip [Esc] button dismisses immediately on click", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/?replay=true", { waitUntil: "domcontentloaded" });

    const dialog = page.getByRole("dialog", { name: "Cambium Research opening sequence" });
    await expect(dialog).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    await page.getByRole("button", { name: "Skip [Esc]" }).click();
    await expect(dialog).toBeHidden({ timeout: 1500 });
  });
});
