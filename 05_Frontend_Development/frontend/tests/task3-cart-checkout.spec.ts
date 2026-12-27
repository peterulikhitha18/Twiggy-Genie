import { expect, test } from "@playwright/test";

async function signupWithAddress(page: import("@playwright/test").Page, prefix: string) {
  const email = `${prefix}.${Date.now()}@example.com`;
  await page.goto("/signup");
  await page.getByLabel("Email Address").fill(email);
  await page.getByLabel("Password (min 8 characters)").fill("StrongPass123");
  await page.getByRole("button", { name: /^Vegetarian/i }).click();
  await page.getByRole("button", { name: "Create Account" }).click();
  await page.waitForURL("**/profile");

  await page.getByRole("button", { name: "Add Address" }).click();
  await page.getByPlaceholder("Indiranagar 100ft Road").fill("Indiranagar 100ft Rd");
  await page.getByRole("button", { name: "Save Address" }).click();
  await expect(page.getByText(/Indiranagar 100ft Rd/)).toBeVisible();
  return email;
}

test.describe("Phase 7 Task 3 — Live Cart, Order Preview & Confirmation Gates", () => {
  test("normal order <= 2000 INR with single confirmation and cart conflict replacement", async ({
    page,
  }) => {
    await signupWithAddress(page, "task3.norm");

    // 1. Add a safe veg dish from R001 (D0003 Rava Upma ₹343)
    await page.goto("/restaurants/R001");
    await page.getByRole("button", { name: "Add to Cart" }).first().click();

    // LiveCartPanel updates
    await expect(page.getByRole("button", { name: "Preview Order" })).toBeVisible();

    // 2. Trigger CART_RESTAURANT_CONFLICT on another open restaurant (R003)
    await page.goto("/restaurants/R003");
    await page.getByRole("button", { name: "Add to Cart" }).first().click();
    await expect(page.getByText("Replace existing cart?")).toBeVisible();
    await page.getByRole("button", { name: "Replace Cart" }).click();
    await expect(page.getByText("Replace existing cart?")).toBeHidden();

    // 3. Open Preview Order modal & verify breakdown + 5-min countdown
    await page.getByRole("button", { name: "Preview Order" }).click();
    await expect(
      page.getByText("Order Preview & Price Breakdown")
    ).toBeVisible();
    await expect(page.getByText("Delivery Fee")).toBeVisible();
    await expect(page.getByText("Taxes (5% GST)")).toBeVisible();
    await expect(page.getByText(/Expires in 0[45]:/)).toBeVisible();

    // 4. Explicit OrderConfirmationModal -> Confirm & Place Order
    await page.getByRole("button", { name: "Proceed to Confirm" }).click();
    await expect(page.getByText("Confirm & Place Your Order")).toBeVisible();
    await page.getByRole("button", { name: "Confirm & Place Order" }).click();

    await page.waitForURL("**/orders/*");
    await expect(page.getByText("Order Placed", { exact: true })).toBeVisible();
  });

  test("high-value order > 2000 INR requires two-step confirmation", async ({
    page,
  }) => {
    await signupWithAddress(page, "task3.high");

    await page.goto("/restaurants/R001");
    // Open DishDetailsModal for the first available dish and add quantity 8 (> ₹2,000)
    await page.getByRole("button", { name: "Details" }).first().click();
    const incBtn = page.getByRole("button", { name: "Increase quantity" });
    for (let i = 0; i < 7; i++) {
      await incBtn.click();
    }
    await page.getByRole("button", { name: /Add 8/ }).click();

    // Preview Order shows > ₹2,000 badge
    await page.getByRole("button", { name: "Preview Order" }).click();
    await expect(
      page.getByText("> ₹2,000 Second Confirmation Required")
    ).toBeVisible();

    // Step 1: OrderConfirmationModal
    await page.getByRole("button", { name: "Proceed to Confirm" }).click();
    await page.getByRole("button", { name: "Confirm & Place Order" }).click();

    // Step 2: HighValueReconfirmModal (button disabled until checkbox checked)
    await expect(page.getByText("Confirm High-Value Order")).toBeVisible();
    const confirmBtn = page.getByRole("button", {
      name: /Yes, Confirm ₹.* Order/,
    });
    await expect(confirmBtn).toBeDisabled();

    await page.getByRole("checkbox").check();
    await expect(confirmBtn).toBeEnabled();
    await confirmBtn.click();

    await page.waitForURL("**/orders/*");
    await expect(page.getByText("Order Placed", { exact: true })).toBeVisible();
  });
});
