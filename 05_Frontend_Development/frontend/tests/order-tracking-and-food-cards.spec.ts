import { expect, test } from "@playwright/test";

test.describe("Live Order Tracking Timeline & Food Image Recommendation Cards", () => {
  test("displays all 5 order stages distinctly across PLACED -> DELIVERED and loads from /orders", async ({
    page,
    request,
  }) => {
    const email = `track.5stage.${Date.now()}@example.com`;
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
    const realOrder = await orderRes.json();

    // Navigate via /orders page to /orders/[id]
    await page.getByRole("link", { name: "Orders" }).click();
    await page.waitForURL("**/orders");
    await page.getByRole("link", { name: "Track Order" }).first().click();
    await page.waitForURL(`**/orders/${realOrder.order_id}`);

    // Verify all 5 exact stage labels and initial PLACED state
    await expect(page.getByText("Order Placed", { exact: true })).toBeVisible();
    await expect(page.getByText("Restaurant Accepted")).toBeVisible();
    await expect(page.getByText("Preparing Your Food")).toBeVisible();
    await expect(page.getByText("Out for Delivery")).toBeVisible();
    await expect(page.getByText("Delivered")).toBeVisible();

    const stages = page.locator("ol[aria-label='Order stages'] > li");
    await expect(stages.nth(0)).toHaveAttribute("data-stage-state", "current");
    await expect(stages.nth(1)).toHaveAttribute("data-stage-state", "upcoming");

    // Verify status transitions update the timeline cleanly
    const statuses = [
      "ACCEPTED",
      "PREPARING",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
    ] as const;

    let currentStatus: string = "PLACED";
    await page.route(
      `**/api/v1/orders/${realOrder.order_id}`,
      async (route) => {
        if (route.request().method() === "GET") {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              ...realOrder,
              status: currentStatus,
              cancellable:
                currentStatus === "PLACED" || currentStatus === "ACCEPTED",
            }),
          });
          return;
        }
        await route.continue();
      }
    );

    for (let i = 0; i < statuses.length; i++) {
      currentStatus = statuses[i];
      await page.reload();
      await expect(page.getByText(currentStatus, { exact: true }).first()).toBeVisible();
      if (currentStatus === "DELIVERED") {
        await expect(stages.nth(4)).toHaveAttribute(
          "data-stage-state",
          "completed"
        );
      } else {
        await expect(stages.nth(i)).toHaveAttribute(
          "data-stage-state",
          "completed"
        );
        await expect(stages.nth(i + 1)).toHaveAttribute(
          "data-stage-state",
          "current"
        );
      }
    }
  });

  test("renders live order tracking and food recommendation cards with images, fallback, and Add to Cart in chat", async ({
    page,
  }) => {
    const email = `chat.cards.${Date.now()}@example.com`;
    await page.goto("/signup");
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password (min 8 characters)").fill("StrongPass123");
    await page.getByRole("button", { name: /^Vegetarian/i }).click();
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.waitForURL("**/profile");

    await page.route("**/api/chat", async (route) => {
      const ssePayload = [
        `data: ${JSON.stringify({ type: "tool_start", tool: "search_restaurants" })}\n\n`,
        `data: ${JSON.stringify({
          type: "tool_result",
          tool: "search_restaurants",
          status: "completed",
          summary: "Found 1 restaurant",
          data: {
            restaurants: [
              {
                id: "R001",
                name: "Spice Garden Biryani",
                city: "Bengaluru",
                cuisine: "Biryani",
                description: "Authentic dum biryani",
                lat: 12.97,
                lng: 77.59,
                rating: 4.6,
                open_hours: "10:00-23:00",
                is_open: true,
                orderable: true,
                price_band: 2,
                estimated_eta_minutes: 28,
                distance_km: 2.1,
              },
            ],
          },
        })}\n\n`,
        `data: ${JSON.stringify({ type: "tool_start", tool: "get_menu" })}\n\n`,
        `data: ${JSON.stringify({
          type: "tool_result",
          tool: "get_menu",
          status: "completed",
          summary: "Loaded dishes",
          data: {
            dishes: [
              {
                id: "D0003",
                restaurant_id: "R001",
                name: "Veg Dum Biryani",
                veg_type: "veg",
                jain_friendly: false,
                spice_level: 2,
                allergens: [],
                allergen_data_verified: true,
                price_paise: 24000,
                price_inr: 240,
                prep_minutes: 20,
                rating: 4.5,
                is_available: true,
                diet_compatible: true,
                safety_status: "PASS",
                safety_reason: null,
                is_safe_for_user: true,
              },
              {
                id: "D9999",
                restaurant_id: "R001",
                name: "Mystery House Special",
                veg_type: "veg",
                jain_friendly: false,
                spice_level: 1,
                allergens: [],
                allergen_data_verified: false,
                price_paise: 18000,
                price_inr: 180,
                prep_minutes: 15,
                rating: 4.2,
                is_available: false,
                diet_compatible: true,
                safety_status: "BLOCK",
                safety_reason: "Currently unavailable",
                is_safe_for_user: false,
              },
            ],
          },
        })}\n\n`,
        `data: ${JSON.stringify({ type: "tool_start", tool: "track_order" })}\n\n`,
        `data: ${JSON.stringify({
          type: "tool_result",
          tool: "track_order",
          status: "completed",
          summary: "Order PREPARING",
          data: {
            order_id: "ord_12345678",
            user_id: "u1",
            confirmation_id: "conf_1",
            idempotency_key: "idem_1",
            restaurant_id: "R001",
            status: "PREPARING",
            cancellable: false,
            delivery_address_snapshot: {},
            price_breakdown: {},
            grand_total_paise: 24000,
            grand_total_inr: 240,
            estimated_eta_minutes: 22,
            items: [],
            status_history: [],
            placed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        })}\n\n`,
        `data: ${JSON.stringify({
          type: "token",
          text: "Here are your recommendations and live order status.",
        })}\n\n`,
        `data: ${JSON.stringify({ type: "done" })}\n\n`,
      ].join("");

      await route.fulfill({
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
        body: ssePayload,
      });
    });

    await page.goto("/chat");
    await page
      .getByPlaceholder(
        "Ask Genie for veg/Jain dishes, budget meals, or order status..."
      )
      .fill("Show biryani and track my order");
    await page.getByRole("button", { name: "Send" }).click();

    // Restaurant visual card + Dish visual card + Fallback placeholder
    await expect(page.getByText("Spice Garden Biryani")).toBeVisible();
    await expect(
      page.locator('img[alt="Veg Dum Biryani"]')
    ).toHaveAttribute("src", "/food/biryani.svg");
    await expect(
      page.locator('[data-food-fallback="true"][aria-label="Mystery House Special placeholder"]')
    ).toBeVisible();

    // Add to Cart for eligible dish connects to authenticated cart
    const addButtons = page.getByRole("button", { name: "Add to Cart" });
    await expect(addButtons.first()).toBeEnabled();
    await expect(
      page.getByRole("button", { name: "Unavailable / Blocked" })
    ).toBeDisabled();
    await addButtons.first().click();

    // Live order tracking card in chat
    await expect(page.getByText("Order #ord_1234")).toBeVisible();
    await expect(page.getByText("Preparing Your Food")).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Track Live/i })
    ).toHaveAttribute("href", "/orders/ord_12345678");
  });

  test("responsive mobile layout renders recommendation cards cleanly", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const email = `mobile.cards.${Date.now()}@example.com`;
    await page.goto("/signup");
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password (min 8 characters)").fill("StrongPass123");
    await page.getByRole("button", { name: /^Vegetarian/i }).click();
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.waitForURL("**/profile");

    await page.goto("/restaurants");
    await expect(
      page.getByRole("heading", { name: "Discover Restaurants" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /View Menu/i }).first()
    ).toBeVisible();
  });
});
