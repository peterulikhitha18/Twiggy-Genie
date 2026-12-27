import { expect, test } from "@playwright/test";

test.describe("Phase 7 Task 5 — AI Chat Workspace & Visible MCP Tool Traces", () => {
  test("chat workspace renders starter prompts, streams SSE tool traces, grounded cards, and syncs live cart", async ({
    page,
    request,
  }) => {
    // 1. Sign up & add default address
    const email = `task5.chat.${Date.now()}@example.com`;
    await page.goto("/signup");
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password (min 8 characters)").fill("StrongPass123");
    await page.getByRole("button", { name: /^Vegetarian/i }).click();
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.waitForURL("**/profile");

    await page.getByRole("button", { name: "Add Address" }).click();
    await page.getByPlaceholder("Indiranagar 100ft Road").fill("Indiranagar");
    await page.getByRole("button", { name: "Save Address" }).click();
    await expect(page.getByText(/Indiranagar/)).toBeVisible();

    // Fetch real restaurant + menu from seeded backend to ground the SSE test payload
    const token = await page.evaluate(() =>
      window.localStorage.getItem("twiggy_genie_token")
    );
    const menuResp = await request.get(
      "http://127.0.0.1:8000/api/v1/restaurants/R001/menu?safe_only=true",
      { headers: { Authorization: `Bearer ${token}` } }
    );
    expect(menuResp.ok()).toBe(true);
    const menuJson = await menuResp.json();
    const safeDish = menuJson.dishes.find(
      (d: { is_available: boolean; is_safe_for_user: boolean }) =>
        d.is_available && d.is_safe_for_user
    );
    expect(safeDish).toBeTruthy();

    // Mock /api/chat SSE stream using real grounded backend data
    await page.route("**/api/chat", async (route) => {
      const events = [
        { type: "tool_start", tool: "search_restaurants", arguments: { city: "Bengaluru" } },
        {
          type: "tool_result",
          tool: "search_restaurants",
          status: "done",
          summary: "Found 1 open match",
          data: { restaurants: [menuJson.restaurant], total_matches: 1 },
        },
        { type: "tool_start", tool: "get_menu", arguments: { restaurant_id: "R001" } },
        {
          type: "tool_result",
          tool: "get_menu",
          status: "done",
          summary: "Loaded menu",
          data: { restaurant: menuJson.restaurant, dishes: [safeDish], total_dishes: 1 },
        },
        { type: "token", text: `Here is a safe vegetarian option from ${menuJson.restaurant.name}.` },
        { type: "done" },
      ];
      const body = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("");
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body,
      });
    });

    // 2. Navigate to /chat and verify starter state + responsive layout
    await page.goto("/chat");
    await expect(page.getByText("Genie AI Food Concierge")).toBeVisible();
    await expect(page.getByText("What are you craving today?")).toBeVisible();

    // Click suggested prompt
    await page
      .getByRole("button", { name: "Find spicy veg dishes under ₹300 in 30 mins" })
      .click();

    // Visible MCP tool activity pills + streaming text + grounded dish card
    await expect(page.getByText("search_restaurants")).toBeVisible();
    await expect(page.getByText("get_menu")).toBeVisible();
    await expect(
      page.getByText(`Here is a safe vegetarian option from ${menuJson.restaurant.name}.`)
    ).toBeVisible();

    // Click Add to Cart on the grounded dish card -> syncs LiveCartPanel via real backend API
    await page.getByRole("button", { name: "Add to Cart" }).first().click();
    await expect(page.getByRole("button", { name: "Preview Order" })).toBeVisible();

    // Verify mobile viewport has no horizontal overflow
    await page.setViewportSize({ width: 375, height: 812 });
    const hasOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);
  });
});
