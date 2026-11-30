import { expect, test, type Page } from "@playwright/test";
import { newEmail, signUp } from "./helpers";

// Test 4 (TEAM-PLAN.md §5, Karim): hands-free mode.
//
// Given hands-free mode is open on step 1 of a recipe with at least 3 steps,
// when the browser hears "next", "next" and "back", then step 2 is on the
// screen and step 2 is the last text read aloud.
//
// Nothing real is used for the voice or the microphone:
// - OpenAI's audio is fixed inside the test (a silent WAV): the browser's requests to our
//   /api/step-audio endpoint are answered by the test, so no OpenAI credit
//   is used.
// - The browser's microphone (SpeechRecognition) is replaced by a fake the
//   test can "speak" into. The fake only hears while it is switched on, so
//   the test also proves the app turns the microphone off while it reads.
// - Audio "plays" instantly: play() finishes after 50 ms.

async function fakeSpeechAndAudio(page: Page) {
  await page.addInitScript(() => {
    type Handler = ((event: unknown) => void) | null;
    class FakeRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      onstart: Handler = null;
      onend: Handler = null;
      onerror: Handler = null;
      onresult: Handler = null;
      listening = false;
      constructor() {
        (window as unknown as { __mic: FakeRecognition }).__mic = this;
      }
      start() {
        if (this.listening) throw new Error("InvalidStateError");
        this.listening = true;
        this.onstart?.({});
      }
      abort() {
        if (!this.listening) return;
        this.listening = false;
        this.onend?.({});
      }
      // What the test "says". Ignored if the microphone is off.
      hear(transcript: string) {
        if (!this.listening) return false;
        this.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript } }] });
        return true;
      }
    }
    Object.assign(window, { SpeechRecognition: FakeRecognition, webkitSpeechRecognition: FakeRecognition });

    HTMLMediaElement.prototype.play = function () {
      setTimeout(() => this.dispatchEvent(new Event("ended")), 50);
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () {};
  });
}

// Waits until the app has finished reading and the microphone is back on,
// then says the command. Fails if the app wasn't listening.
async function say(page: Page, command: string) {
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __mic?: { listening: boolean } }).__mic?.listening))
    .toBe(true);
  const heard = await page.evaluate(
    (c) => (window as unknown as { __mic: { hear(t: string): boolean } }).__mic.hear(c),
    command,
  );
  expect(heard).toBe(true);
}

test('Voice commands "next", "next", "back" end on step 2, and step 2 is the last thing read', async ({ page }) => {
  await fakeSpeechAndAudio(page);
  await signUp(page, newEmail("handsfree"));

  // Fixed answer from our audio endpoint, and a list of what was asked for.
  const audioAsked: string[] = [];
  await page.route("**/api/step-audio?*", async (route) => {
    audioAsked.push(new URL(route.request().url()).searchParams.toString());
    await route.fulfill({ status: 200, contentType: "audio/wav", body: silentWav() });
  });

  // A shared recipe with 7 steps.
  await page.goto("/browse?q=Chicken+Chop+Suey");
  await page.getByRole("link", { name: /Chicken Chop Suey Stir-Fry/ }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Chicken Chop Suey Stir-Fry");
  const recipeId = new URL(page.url()).pathname.split("/").pop();

  // The steps as the recipe page shows them, without "1.", "2."…
  const instructions = await page.getByRole("heading", { name: "Instructions" }).locator("xpath=../..").locator("p").innerText();
  const steps = instructions.split("\n").map((l) => l.replace(/^\d+\.\s*/, "").trim()).filter(Boolean);
  expect(steps.length).toBeGreaterThanOrEqual(3);

  // Given hands-free mode is open on step 1…
  await page.getByRole("button", { name: "Hands-free mode" }).click();
  const dialog = page.getByRole("dialog", { name: "Hands-free mode" });
  await expect(dialog).toContainText(`Step 1 of ${steps.length}`);
  await expect(dialog).toContainText(steps[0]);
  await expect(dialog).toHaveAttribute("data-last-read", `Step 1. ${steps[0]}`);

  // The privacy note is on screen before the microphone turns on.
  await expect(dialog.getByText("some browsers (such as Chrome) send it to their own servers")).toBeVisible();

  // Our server's audio played: the browser's own voice wasn't needed.
  await expect(dialog.getByText("Using your browser's voice")).toBeHidden();

  // …when the browser hears "next", "next" and "back"…
  await say(page, "next");
  await expect(dialog).toContainText(`Step 2 of ${steps.length}`);
  await say(page, "next please");
  await expect(dialog).toContainText(`Step 3 of ${steps.length}`);
  await say(page, "go back");

  // …then step 2 is on the screen and is the last text read aloud.
  await expect(dialog).toContainText(`Step 2 of ${steps.length}`);
  await expect(dialog).toContainText(steps[1]);
  await expect(dialog).not.toContainText(steps[2]);
  await expect(dialog).toHaveAttribute("data-last-read", `Step 2. ${steps[1]}`);

  await expect(dialog.getByText("Using your browser's voice")).toBeHidden();

  // Each step's audio was asked for once, in order: going back to step 2
  // reused the audio already loaded instead of asking the server again.
  expect(audioAsked).toEqual([0, 1, 2].map((step) => `recipe=${recipeId}&step=${step}`));

  // "stop" closes hands-free mode and turns the microphone off.
  await say(page, "stop");
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { __mic: { listening: boolean } }).__mic.listening)).toBe(false);
});

// A real, silent WAV file (0.1 s), so the browser accepts it as audio.
function silentWav() {
  const samples = 800;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples * 2, 40);
  return wav;
}
