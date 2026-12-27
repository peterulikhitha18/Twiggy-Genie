import { expect, test } from "@playwright/test";

test.describe("AI Voice Responses & Smart Suggested Prompts", () => {
  test("supports smart suggestion chips and SpeechSynthesis play/stop without breaking voice input", async ({
    page,
  }) => {
    const email = `voice.tts.${Date.now()}@example.com`;
    await page.goto("/signup");
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password (min 8 characters)").fill("StrongPass123");
    await page.getByRole("button", { name: /^Vegetarian/i }).click();
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.waitForURL("**/profile");

    await page.route("**/api/chat", async (route) => {
      const reqBody = route.request().postDataJSON() as {
        messages: Array<{ content: string }>;
      };
      const lastMsg = reqBody.messages[reqBody.messages.length - 1]?.content || "";
      const events = [
        { type: "token", text: `Genie reply for: **${lastMsg}**` },
        { type: "done" },
      ];
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""),
      });
    });

    await page.addInitScript(() => {
      const spokenTexts: string[] = [];
      let cancelCount = 0;

      class MockUtterance {
        text: string;
        lang = "en-IN";
        rate = 1;
        voice: unknown = null;
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(text: string) {
          this.text = text;
        }
      }

      (
        window as unknown as {
          SpeechSynthesisUtterance: typeof MockUtterance;
          __ttsState: { spokenTexts: string[]; getCancelCount: () => number };
        }
      ).SpeechSynthesisUtterance = MockUtterance;
      (
        window as unknown as {
          __ttsState: { spokenTexts: string[]; getCancelCount: () => number };
        }
      ).__ttsState = {
        spokenTexts,
        getCancelCount: () => cancelCount,
      };

      Object.defineProperty(window, "speechSynthesis", {
        configurable: true,
        value: {
          getVoices: () => [
            { name: "Hindi Standard", lang: "hi-IN" },
            { name: "Google UK English Natural", lang: "en-GB" },
          ],
          speak: (u: MockUtterance) => {
            spokenTexts.push(u.text);
            u.onstart?.();
          },
          cancel: () => {
            cancelCount += 1;
          },
        },
      });
    });

    await page.goto("/chat");

    // Verify all 5 smart prompt chips are visible below chat input
    const chipsBar = page.getByLabel("Smart suggested prompts");
    await expect(chipsBar.getByRole("button", { name: "Veg restaurants" })).toBeVisible();
    await expect(chipsBar.getByRole("button", { name: "Jain food" })).toBeVisible();
    await expect(chipsBar.getByRole("button", { name: "Budget under ₹250" })).toBeVisible();
    await expect(chipsBar.getByRole("button", { name: "Discover restaurants" })).toBeVisible();
    await expect(chipsBar.getByRole("button", { name: "Track my order" })).toBeVisible();

    // Click a smart suggestion chip -> submits through /api/chat
    await chipsBar.getByRole("button", { name: "Jain food" }).click();
    await expect(
      page.getByText(/Genie reply for: \*\*Find Jain-friendly dishes near me\*\*/)
    ).toBeVisible();

    // Play AI voice response
    const listenBtn = page.getByRole("button", { name: "Listen to response" });
    await expect(listenBtn).toBeVisible();
    await listenBtn.click();

    const spoken = await page.evaluate(
      () =>
        (
          window as unknown as {
            __ttsState: { spokenTexts: string[] };
          }
        ).__ttsState.spokenTexts
    );
    expect(spoken[0]).toBe("Genie reply for: Find Jain-friendly dishes near me");

    // Stop AI voice response
    const stopBtn = page.getByRole("button", { name: "Stop speaking response" });
    await expect(stopBtn).toBeVisible();
    await stopBtn.click();
    await expect(
      page.getByRole("button", { name: "Listen to response" })
    ).toBeVisible();
    const cancels = await page.evaluate(
      () =>
        (
          window as unknown as {
            __ttsState: { getCancelCount: () => number };
          }
        ).__ttsState.getCancelCount()
    );
    expect(cancels).toBeGreaterThanOrEqual(2);

    // Mobile responsive check (no horizontal overflow)
    await page.setViewportSize({ width: 375, height: 812 });
    const hasOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);
  });

  test("handles unsupported SpeechSynthesis gracefully", async ({ page }) => {
    const email = `voice.tts.unsup.${Date.now()}@example.com`;
    await page.goto("/signup");
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password (min 8 characters)").fill("StrongPass123");
    await page.getByRole("button", { name: /^Vegetarian/i }).click();
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.waitForURL("**/profile");

    await page.route("**/api/chat", async (route) => {
      const events = [
        { type: "token", text: "Budget meals available under 250." },
        { type: "done" },
      ];
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""),
      });
    });

    await page.addInitScript(() => {
      const win = window as unknown as Record<string, unknown>;
      delete win.speechSynthesis;
      delete win.SpeechSynthesisUtterance;
    });

    await page.goto("/chat");
    await page
      .getByLabel("Smart suggested prompts")
      .getByRole("button", { name: "Budget under ₹250" })
      .click();
    await expect(
      page.getByText("Budget meals available under 250.")
    ).toBeVisible();

    await page.getByRole("button", { name: "Listen to response" }).click();
    await expect(
      page.getByText("Voice playback is not supported in this browser.")
    ).toBeVisible();
  });
});
