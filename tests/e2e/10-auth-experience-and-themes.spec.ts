import { test, expect } from "@playwright/test";
import { authenticateE2eSession } from "./helpers/auth-session";

test.describe("10: Authentication Experience, Redirect Context, Dark Mode & Validation", () => {
  test("Sign-in preserves redirect context across /sign-up, settles CambiumAuthNetwork, and toggles password visibility", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/sign-in?notice=auth_required&redirect=%2Fworkspace", {
      waitUntil: "load",
    });

    await expect(page.getByText("Access to institutional workspaces")).toBeVisible();
    await expect(page.getByText("→ /workspace")).toBeVisible();
    await expect(page.getByText("Smooth access,")).toBeVisible();
    await expect(page.getByText("Grounded RAG & Citation Match")).toBeVisible();
    await expect(page.getByText("ORCID 2.0")).toBeVisible();
    const hasLeftScroll = await page.evaluate(() => {
      const main = document.querySelector("main#main-content");
      return main ? main.scrollHeight > main.clientHeight + 2 : false;
    });
    expect(hasLeftScroll).toBe(false);

    // Password visibility toggle
    const pwdInput = page.locator("#sign-in-password");
    await pwdInput.fill("ScholarPass123!");
    await expect(pwdInput).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(pwdInput).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(pwdInput).toHaveAttribute("type", "password");

    // Inline email validation keeps typed password intact
    await page.locator("#sign-in-email").fill("invalid-email");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.locator("#sign-in-email")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#sign-in-email-error")).toBeVisible();
    await expect(pwdInput).toHaveValue("ScholarPass123!");

    // Preserve redirect param across Create account link and verify shared Dashboard Cutout on /sign-up
    await page.getByRole("link", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/sign-up\?redirect=%2Fworkspace/);
    await expect(page.getByText("Smooth access,")).toBeVisible();
    await expect(page.getByText("At least 8 characters")).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("University Portal SSO modal shows honest SAML metadata configuration notice and closes cleanly on Escape", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/sign-in", { waitUntil: "load" });

    await page
      .getByRole("button", { name: /Sign in with University Portal/i })
      .click();

    const dialog = page.getByRole("dialog", { name: "University Portal Access" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("University SSO requires tenant SAML metadata onboarding");

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("Forgot password and reset password support Dark Mode, reduced motion, and compact 320px mobile viewports", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 568 });
    await page.addInitScript(() => {
      localStorage.setItem("cambium-theme", "dark");
    });

    await page.goto("/forgot-password", { waitUntil: "load" });

    const darkMetrics = await page.evaluate(() => {
      const h1 = document.querySelector("h1");
      return {
        isDarkClass: document.documentElement.classList.contains("dark"),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        h1Color: h1 ? getComputedStyle(h1).color : "",
      };
    });

    expect(darkMetrics.overflow).toBeLessThanOrEqual(1);
    expect(darkMetrics.isDarkClass).toBe(true);
    // Primary dark mode ink #EDEAE2 -> rgb(237, 234, 226)
    expect(darkMetrics.h1Color).toBe("rgb(237, 234, 226)");

    // Invalid email inline error
    await page.locator("#forgot-password-email").fill("bad-format");
    await page.getByRole("button", { name: /Send 6-digit code/i }).click();
    await expect(page.locator("#forgot-password-email-error")).toBeVisible();

    // Valid email transitions cleanly to /verify-otp with 6-digit accessible inputs
    await page.locator("#forgot-password-email").fill("researcher@stanford.edu");
    await page.getByRole("button", { name: /Send 6-digit code/i }).click();
    await expect(page).toHaveURL(/\/verify-otp\?email=researcher%40stanford\.edu/);
    await expect(page.getByRole("textbox", { name: "Digit 1 of 6" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Digit 6 of 6" })).toBeVisible();

    await page.goto("/reset-password", { waitUntil: "load" });
    const resetH1Color = await page.evaluate(() => {
      const h1 = document.querySelector("h1");
      return h1 ? getComputedStyle(h1).color : "";
    });
    expect(resetH1Color).toBe("rgb(237, 234, 226)");
    await expect(page.getByRole("heading", { name: /Reset token required/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Request new reset code/i })).toBeVisible();

    await page.goto("/reset-password?token=e2e-check-token", { waitUntil: "load" });
    await expect(page.getByRole("heading", { name: /Set a new password/i })).toBeVisible();
    await expect(page.locator("#reset-new-password")).toBeVisible();
    await expect(page.locator("#reset-confirm-password")).toBeVisible();
  });

  test("Settings Security & 2FA section validates real Change Password form inputs", async ({
    page,
  }) => {
    await authenticateE2eSession(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/settings?tab=security", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#main-content")).toBeVisible({ timeout: 15000 });

    const cookieEssentialBtn = page.getByRole("button", { name: "Essential Only" });
    if (await cookieEssentialBtn.isVisible().catch(() => false)) {
      await cookieEssentialBtn.click();
    }

    await expect(page.getByRole("heading", { name: "Security & Access" })).toBeVisible({
      timeout: 10000,
    });
    await page.getByRole("button", { name: /Change password/i }).click();

    await page.locator("#settings-current-password").fill("OldPass123!");
    await page.locator("#settings-new-password").fill("NewPass456!");
    await page.locator("#settings-confirm-password").fill("DifferentPass456!");
    await page.getByRole("button", { name: "Update password" }).click();

    await expect(page.getByText("New password and confirmation do not match.")).toBeVisible();
  });
});
