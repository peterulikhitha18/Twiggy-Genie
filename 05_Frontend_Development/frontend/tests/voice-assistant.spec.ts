import { expect, test } from "@playwright/test";

test.describe("Voice Assistant — Web Speech API & Chat Integration", () => {
  test("supports granted mic, listening animation, editable transcript, stop recording, permission denied, empty speech, and normal text chat", async ({
    page,
  }) => {
    // Sign up a real test user so /chat is authenticated
    const email = `voice.test.${Date.now()}@example.com`;
    await page.goto("/signup");
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password (min 8 characters)").fill("StrongPass123");
    await page.getByRole("button", { name: /^Vegetarian/i }).click();
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.waitForURL("**/profile");

    // Mock /api/chat SSE response so we verify recognized & typed text flow cleanly
    await page.route("**/api/chat", async (route) => {
      const reqBody = route.request().postDataJSON() as {
        messages: Array<{ content: string }>;
      };
      const lastMsg = reqBody.messages[reqBody.messages.length - 1]?.content || "";
      const events = [
        { type: "token", text: `Genie received: ${lastMsg}` },
        { type: "done" },
      ];
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""),
      });
    });

    // Inject controllable SpeechRecognition mock
    await page.addInitScript(() => {
      class MockSpeechRecognition {
        lang = "en-IN";
        interimResults = true;
        continuous = false;
        onstart: (() => void) | null = null;
        onresult: ((evt: unknown) => void) | null = null;
        onerror: ((evt: unknown) => void) | null = null;
        onend: (() => void) | null = null;

        start() {
          (window as unknown as { __mockRec?: MockSpeechRecognition }).__mockRec = this;
          this.onstart?.();
        }
        stop() {
          this.onend?.();
        }
        abort() {
          this.onend?.();
        }
      }
      (
        window as unknown as { SpeechRecognition: typeof MockSpeechRecognition }
      ).SpeechRecognition = MockSpeechRecognition;
    });

    await page.goto("/chat");
    const micBtn = page.getByRole("button", { name: "Start voice input" });
    const textarea = page.getByLabel("Ask Twiggy Genie");

    // 1. Permission granted -> listening animation -> editable transcript -> send
    await micBtn.click();
    await expect(page.getByText("Listening…")).toBeVisible();
    await page.evaluate(() => {
      const rec = (
        window as unknown as {
          __mockRec: {
            onresult: (e: unknown) => void;
            onend: () => void;
          };
        }
      ).__mockRec;
      rec.onresult({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: "Find veg biryani" } }],
      });
      rec.onend();
    });
    await expect(textarea).toHaveValue("Find veg biryani");
    await textarea.fill("Find veg biryani in Bengaluru");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(
      page.getByText("Genie received: Find veg biryani in Bengaluru")
    ).toBeVisible();

    // 2. Stop recording
    await micBtn.click();
    await expect(page.getByText("Listening…")).toBeVisible();
    await page.getByRole("button", { name: "Stop recording" }).click();
    await expect(page.getByText("Listening…")).toBeHidden();

    // 3. Microphone permission denied
    await micBtn.click();
    await page.evaluate(() => {
      const rec = (
        window as unknown as {
          __mockRec: { onerror: (e: unknown) => void };
        }
      ).__mockRec;
      rec.onerror({ error: "not-allowed" });
    });
    await expect(
      page.getByText(/Microphone permission was denied/i)
    ).toBeVisible();

    // 4. Empty speech (no-speech)
    await micBtn.click();
    await page.evaluate(() => {
      const rec = (
        window as unknown as {
          __mockRec: { onerror: (e: unknown) => void };
        }
      ).__mockRec;
      rec.onerror({ error: "no-speech" });
    });
    await expect(page.getByText(/No speech detected/i)).toBeVisible();
  });

  test("shows graceful message when SpeechRecognition is unsupported and keeps text chat working", async ({
    page,
  }) => {
    const email = `voice.unsup.${Date.now()}@example.com`;
    await page.goto("/signup");
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password (min 8 characters)").fill("StrongPass123");
    await page.getByRole("button", { name: /^Vegetarian/i }).click();
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.waitForURL("**/profile");

    await page.route("**/api/chat", async (route) => {
      const events = [
        { type: "token", text: "Text chat works without voice." },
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
      delete win.SpeechRecognition;
      delete win.webkitSpeechRecognition;
    });

    await page.goto("/chat");
    await expect(
      page.getByText(/Voice input is unavailable in this browser/i)
    ).toBeVisible();

    await page.getByRole("button", { name: "Start voice input" }).click();
    await expect(
      page.getByText(/Voice input is not supported in this browser/i)
    ).toBeVisible();

    // Normal text chat remains functional
    await page.getByLabel("Ask Twiggy Genie").fill("Show veg restaurants");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Text chat works without voice.")).toBeVisible();
  });
});
