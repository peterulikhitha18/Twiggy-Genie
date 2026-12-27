import { expect, test } from "@playwright/test";

test.describe("Phase 7 Task 1 — Design System, Responsive Shell, Auth & Profile", () => {
  test("responsive landing page across mobile, tablet, and desktop", async ({
    page,
  }) => {
    for (const vp of [
      { name: "mobile", width: 375, height: 812 },
      { name: "tablet", width: 768, height: 1024 },
      { name: "desktop", width: 1280, height: 800 },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/");
      await expect(
        page.getByRole("heading", { name: /Order food that respects your/i })
      ).toBeVisible();

      const hasOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth
      );
      expect(hasOverflow, `${vp.name} has horizontal overflow`).toBe(false);

      const menuBtn = page.getByRole("button", { name: /Open menu/i });
      if (vp.width < 768) {
        await expect(menuBtn).toBeVisible();
      } else {
        await expect(menuBtn).toBeHidden();
      }
    }
  });

  test("signup, profile update, address creation, logout, and login against backend", async ({
    page,
  }) => {
    const uniqueEmail = `genie.e2e.${Date.now()}@example.com`;
    const password = "StrongPassword123";

    // 1. Signup
    await page.goto("/signup");
    await page.getByLabel("Full Name").fill("Likhitha E2E");
    await page.getByLabel("Email Address").fill(uniqueEmail);
    await page.getByLabel("Password (min 8 characters)").fill(password);
    await page.getByLabel("Max Budget (₹, optional)").fill("500");
    await page.getByRole("button", { name: /Jain/i }).click();
    await page.getByRole("button", { name: /peanut/i }).click();
    await page.getByRole("button", { name: "Create Account" }).click();

    await page.waitForURL("**/profile");
    await expect(page.getByText(uniqueEmail)).toBeVisible();

    // 2. Profile update + reload persistence
    await page.getByRole("button", { name: /^Vegetarian/i }).click();
    await page.getByLabel("Default Max Budget (₹)").fill("750");
    await page.getByRole("button", { name: "Save Preferences" }).click();
    await expect(
      page.getByText(/Preferences saved\./i)
    ).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Default Max Budget (₹)")).toHaveValue("750");

    // 3. Add delivery address
    await page.getByRole("button", { name: "Add Address" }).click();
    await page.getByPlaceholder("Indiranagar 100ft Road").fill("Indiranagar 100ft Rd");
    await page.getByPlaceholder("560038").fill("560038");
    await page.getByRole("button", { name: "Save Address" }).click();
    await expect(page.getByText(/Indiranagar 100ft Rd/)).toBeVisible();

    // 4. Logout and Login
    await page.getByRole("button", { name: "Logout" }).click();
    await page.waitForURL("**/login");
    await page.getByLabel("Email Address").fill(uniqueEmail);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign In" }).click();

    await page.waitForURL("**/profile");
    await expect(page.getByText(uniqueEmail)).toBeVisible();
  });
});
