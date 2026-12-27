import { expect, test } from "@playwright/test";

test.describe("Phase 7 Task 2 — Restaurant Discovery, Menu Safety & Order Tracking", () => {
  test("restaurant discovery filters, closed restaurant handling, and unverified allergen warnings", async ({
    page,
  }) => {
    // Sign up as a veg + peanut-allergic user so safety badges & unverified warnings are active
    const email = `task2.cat.${Date.now()}@example.com`;
    await page.goto("/signup");
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password (min 8 characters)").fill("StrongPass123");
    await page.getByRole("button", { name: /^Vegetarian/i }).click();
    await page.getByRole("button", { name: /peanut/i }).click();
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.waitForURL("**/profile");

    // 1. Navigate to /restaurants
    await page.getByRole("link", { name: "Restaurants" }).click();
    await page.waitForURL("**/restaurants");
    await expect(
      page.getByRole("heading", { name: "Discover Restaurants" })
    ).toBeVisible();
    await expect(page.getByText(/Showing \d+ of \d+ matches/)).toBeVisible();

    // Uncheck "Open restaurants only" to verify Closed restaurant badge
    await page.getByLabel("Open restaurants only").uncheck();
    await expect(page.getByText("Closed").first()).toBeVisible();

    // Open a closed restaurant menu and verify closed banner
    await page.getByRole("link", { name: "View Menu (Closed)" }).first().click();
    await page.waitForURL("**/restaurants/*");
    await expect(
      page.getByText(/currently closed and not accepting orders/i)
    ).toBeVisible();

    // 2. Open an open restaurant menu (R001) and verify unverified allergen warning + DishDetailsModal
    await page.goto("/restaurants/R001");
    await expect(page.getByText("Restaurant Info")).toBeVisible();
    await expect(
      page.getByText(/Allergen information is unverified by the restaurant/i).first()
    ).toBeVisible();

    // Open DishDetailsModal
    await page.getByRole("button", { name: "Details" }).first().click();
    await expect(page.getByText("Allergen & Dietary Safety")).toBeVisible();
  });

  test("order history, 5-stage tracking timeline, and cancellation modal", async ({
    page,
    request,
  }) => {
    // Create a user via signup UI, then place an order via real backend APIs using that user's token
    const email = `task2.ord.${Date.now()}@example.com`;
    await page.goto("/signup");
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password (min 8 characters)").fill("StrongPass123");
    await page.getByRole("button", { name: /^Vegetarian/i }).click();
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.waitForURL("**/profile");

    // Add default delivery address on /profile
    await page.getByRole("button", { name: "Add Address" }).click();
    await page.getByPlaceholder("Indiranagar 100ft Road").fill("MG Road");
    await page.getByRole("button", { name: "Save Address" }).click();
    await expect(page.getByText(/MG Road/)).toBeVisible();

    const token = await page.evaluate(() =>
      window.localStorage.getItem("twiggy_genie_token")
    );
    expect(token).toBeTruthy();

    const headers = { Authorization: `Bearer ${token}` };
    const addRes = await request.post("http://127.0.0.1:8000/api/v1/cart/items", {
      headers,
      data: { restaurant_id: "R001", dish_id: "D0003", quantity: 1 },
    });
    expect(addRes.ok()).toBe(true);

    const prevRes = await request.post(
      "http://127.0.0.1:8000/api/v1/orders/preview",
      { headers, data: {} }
    );
    expect(prevRes.ok()).toBe(true);
    const prevBody = await prevRes.json();

    const orderRes = await request.post("http://127.0.0.1:8000/api/v1/orders", {
      headers,
      data: { confirmation_id: prevBody.confirmation_id },
    });
    expect(orderRes.ok()).toBe(true);
    const orderBody = await orderRes.json();

    // 1. Navigate to /orders and verify order appears
    await page.getByRole("link", { name: "Orders" }).click();
    await page.waitForURL("**/orders");
    await expect(page.getByText(`Restaurant R001`)).toBeVisible();

    // 2. Navigate to /orders/[id] and verify 5 stages + Cancel Order modal
    await page.getByRole("link", { name: "Track Order" }).first().click();
    await page.waitForURL(`**/orders/${orderBody.order_id}`);

    await expect(page.getByText("Order Placed", { exact: true })).toBeVisible();
    await expect(page.getByText("Restaurant Accepted")).toBeVisible();
    await expect(page.getByText("Preparing Your Food")).toBeVisible();
    await expect(page.getByText("Out for Delivery")).toBeVisible();
    await expect(page.getByText("Delivered")).toBeVisible();

    // Cancel order via modal
    await page.getByRole("button", { name: "Cancel Order" }).click();
    await page.getByLabel("Cancellation Reason").fill("Testing Task 2 cancel");
    await page.getByRole("button", { name: "Confirm Cancellation" }).click();
    await expect(page.getByText("This order has been cancelled.")).toBeVisible();
  });
});
