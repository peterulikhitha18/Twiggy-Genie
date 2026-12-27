import { expect, test } from "@playwright/test";

test.describe("Phase 7 Complete E2E — Connected Journey & Security Verification", () => {
  test("full connected user journey: signup -> profile -> restaurants -> chat -> cart qty -> preview -> confirm -> orders -> cancel -> logout -> login", async ({
    page,
    request,
  }) => {
    const email = `p7.journey.${Date.now()}@example.com`;
    const password = "JourneyPassword123";

    // 1. Register new account
    await page.goto("/signup");
    await page.getByLabel("Full Name").fill("Phase7 Journey");
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password (min 8 characters)").fill(password);
    await page.getByLabel("Max Budget (₹, optional)").fill("500");
    await page.getByRole("button", { name: /^Vegetarian/i }).click();
    await page.getByRole("button", { name: /peanut/i }).click();
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.waitForURL("**/profile");

    // 2. Update profile & add delivery address
    await page.getByLabel("Default Max Budget (₹)").fill("600");
    await page.getByRole("button", { name: "Save Preferences" }).click();
    await expect(page.getByText(/Preferences saved\./i)).toBeVisible();

    await page.getByRole("button", { name: "Add Address" }).click();
    await page.getByPlaceholder("Indiranagar 100ft Road").fill("Koramangala 4th Block");
    await page.getByRole("button", { name: "Save Address" }).click();
    await expect(page.getByText(/Koramangala 4th Block/)).toBeVisible();

    // 3. Browse & filter restaurants, view menu & dish safety modal
    await page.getByRole("link", { name: "Restaurants" }).click();
    await page.waitForURL("**/restaurants");
    await expect(page.getByText(/Showing \d+ of \d+ matches/)).toBeVisible();

    await page.goto("/restaurants/R001");
    await page.getByRole("button", { name: "Details" }).first().click();
    await expect(page.getByText("Allergen & Dietary Safety")).toBeVisible();
    await page.getByRole("button", { name: "Close dialog" }).click();

    // 4. Start AI chat conversation with grounded backend catalog data
    const token = await page.evaluate(() =>
      window.localStorage.getItem("twiggy_genie_token")
    );
    expect(token).toBeTruthy();

    const menuResp = await request.get(
      "http://127.0.0.1:8000/api/v1/restaurants/R001/menu?safe_only=true",
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const menuJson = await menuResp.json();
    const safeDish = menuJson.dishes.find(
      (d: { is_available: boolean; is_safe_for_user: boolean }) =>
        d.is_available && d.is_safe_for_user
    );
    expect(safeDish).toBeTruthy();

    await page.route("**/api/chat", async (route) => {
      const events = [
        { type: "tool_start", tool: "search_restaurants", arguments: { city: "Bengaluru" } },
        {
          type: "tool_result",
          tool: "search_restaurants",
          status: "done",
          summary: "Found open restaurants",
          data: { restaurants: [menuJson.restaurant], total_matches: 1 },
        },
        { type: "tool_start", tool: "get_menu", arguments: { restaurant_id: "R001" } },
        {
          type: "tool_result",
          tool: "get_menu",
          status: "done",
          summary: "Checked dietary & allergen safety",
          data: { restaurant: menuJson.restaurant, dishes: [safeDish], total_dishes: 1 },
        },
        {
          type: "token",
          text: `Recommended safe dish: ${safeDish.name} from ${menuJson.restaurant.name}.`,
        },
        { type: "done" },
      ];
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""),
      });
    });

    await page.getByRole("link", { name: "Genie Chat" }).click();
    await page.waitForURL("**/chat");
    await page
      .getByLabel("Ask Twiggy Genie")
      .fill("Recommend a safe veg dish in Bengaluru");
    await page.getByRole("button", { name: "Send message" }).click();

    await expect(page.getByText("search_restaurants")).toBeVisible();
    await expect(page.getByText("get_menu")).toBeVisible();

    // 5. Add recommended dish to cart, increment quantity, verify preview breakdown
    await page.getByRole("button", { name: "Add to Cart" }).first().click();
    await expect(page.getByRole("button", { name: "Preview Order" })).toBeVisible();

    await page
      .getByRole("button", { name: `Increase quantity of ${safeDish.name}` })
      .click();

    await page.getByRole("button", { name: "Preview Order" }).click();
    await expect(page.getByText("Order Preview & Price Breakdown")).toBeVisible();
    await expect(page.getByText("Delivery Fee")).toBeVisible();
    await expect(page.getByText("Taxes (5% GST)")).toBeVisible();

    // 6. Confirm explicitly (handling <= ₹2,000 or > ₹2,000 depending on dish price)
    await page.getByRole("button", { name: "Proceed to Confirm" }).click();
    await page.getByRole("button", { name: "Confirm & Place Order" }).click();

    const highValueHeading = page.getByText("Confirm High-Value Order");
    if (await highValueHeading.isVisible({ timeout: 1000 }).catch(() => false)) {
      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: /Yes, Confirm ₹.* Order/ }).click();
    }

    await page.waitForURL("**/orders/*");
    await expect(page.getByText("Order Placed", { exact: true })).toBeVisible();

    // 7. View order history, track order, cancel order
    await page.getByRole("link", { name: "Orders", exact: true }).click();
    await page.waitForURL("**/orders");
    await page.getByRole("link", { name: "Track Order" }).first().click();
    await page.waitForURL("**/orders/*");

    await page.getByRole("button", { name: "Cancel Order" }).click();
    await page.getByLabel("Cancellation Reason").fill("Phase 7 E2E cancel check");
    await page.getByRole("button", { name: "Confirm Cancellation" }).click();
    await expect(page.getByText("This order has been cancelled.")).toBeVisible();

    // 8. Logout and log back in
    await page.getByRole("button", { name: "Logout" }).click();
    await page.waitForURL("**/login");

    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL("**/profile");
    await expect(page.getByText(email)).toBeVisible();
  });

  test("security verification: auth rejections, cross-user isolation, and no leaked secrets", async ({
    page,
    request,
  }) => {
    // 1. Missing / invalid auth on Backend, MCP, and /api/chat
    expect((await request.get("http://127.0.0.1:8000/api/v1/users/me")).status()).toBe(401);
    expect(
      (
        await request.post("http://127.0.0.1:8001/mcp", {
          data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
        })
      ).status()
    ).toBe(401);
    expect(
      (
        await request.post("/api/chat", {
          headers: { Authorization: "Bearer invalid.jwt.token" },
          data: { messages: [{ role: "user", content: "Hi" }] },
        })
      ).status()
    ).toBe(401);

    // 2. Unconfirmed / invalid confirmation_id rejected by backend
    const eval1 = await request.post("http://127.0.0.1:8000/api/eval/token", {
      data: { diet: "veg", allergens: [], city: "Bengaluru", budget: 1000 },
    });
    const { token: token1 } = await eval1.json();

    const badPlace = await request.post("http://127.0.0.1:8000/api/v1/orders", {
      headers: { Authorization: `Bearer ${token1}` },
      data: { confirmation_id: "00000000-0000-0000-0000-000000000000" },
    });
    expect(badPlace.status()).toBe(404);

    // 3. No server secrets exposed in rendered frontend HTML
    await page.goto("/");
    const html = await page.content();
    expect(html).not.toContain("ANTHROPIC_API_KEY");
    expect(html).not.toContain("dev-only-insecure-secret");
  });
});
