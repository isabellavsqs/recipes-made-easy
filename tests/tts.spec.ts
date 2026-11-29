import { expect, test } from "@playwright/test";
import { parseCommand, spokenStep, splitSteps } from "../src/lib/hands-free-core";
import { audioKey, getOrCreateAudio, synthesize, type AudioStore } from "../src/lib/tts-core";

// Hands-free server code, tested on its own (no browser, no Supabase, no
// real OpenAI key). OpenAI's answer is faked, and the Supabase store is a
// Map, so we check what our code does with the answer: what it saves, when
// it reuses the saved copy, and which friendly error it gives.

const MP3 = new TextEncoder().encode("fake mp3").buffer as ArrayBuffer;
const realFetch = globalThis.fetch;
const realEnv = { ...process.env };

function memoryStore() {
  const files = new Map<string, ArrayBuffer>();
  const saved: { key: string; text: string; model: string; voice: string }[] = [];
  const store: AudioStore = {
    load: async (key) => files.get(key) ?? null,
    save: async ({ audio, ...row }) => {
      files.set(row.key, audio);
      saved.push(row);
    },
  };
  return { store, saved };
}

test.beforeEach(() => {
  process.env.OPENAI_API_KEY = "test-key";
  delete process.env.OPENAI_TTS_MODEL;
  delete process.env.OPENAI_TTS_VOICE;
});

test.afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...realEnv };
});

test("each step is paid for once: the second request, by anyone, uses the saved copy", async () => {
  const { store, saved } = memoryStore();
  let openAiCalls = 0;
  const speak = async () => {
    openAiCalls++;
    return { ok: true as const, audio: MP3 };
  };

  const first = await getOrCreateAudio("Step 1. Slice the chicken.", store, speak);
  const second = await getOrCreateAudio("Step 1. Slice the chicken.", store, speak);

  expect(first).toMatchObject({ ok: true, cached: false });
  expect(second).toMatchObject({ ok: true, cached: true });
  expect(openAiCalls).toBe(1);
  expect(saved).toEqual([
    { key: audioKey("Step 1. Slice the chicken.", "tts-1", "alloy"), text: "Step 1. Slice the chicken.", model: "tts-1", voice: "alloy" },
  ]);
});

test("an edited step, or a new voice, never plays the old audio", async () => {
  const { store } = memoryStore();
  let openAiCalls = 0;
  const speak = async () => {
    openAiCalls++;
    return { ok: true as const, audio: MP3 };
  };

  await getOrCreateAudio("Step 1. Slice the chicken.", store, speak);
  const edited = await getOrCreateAudio("Step 1. Slice the chicken thinly.", store, speak);
  process.env.OPENAI_TTS_VOICE = "nova";
  const newVoice = await getOrCreateAudio("Step 1. Slice the chicken.", store, speak);

  expect(edited).toMatchObject({ cached: false });
  expect(newVoice).toMatchObject({ cached: false });
  expect(openAiCalls).toBe(3);
});

test("if saving fails, the user still hears the step", async () => {
  const store: AudioStore = {
    load: async () => null,
    save: async () => {
      throw new Error("Supabase is down");
    },
  };
  const result = await getOrCreateAudio("Step 1.", store, async () => ({ ok: true, audio: MP3 }));
  expect(result).toMatchObject({ ok: true, cached: false });
});

test("an OpenAI failure is not saved, so the next request tries again", async () => {
  const { store, saved } = memoryStore();
  const result = await getOrCreateAudio("Step 1.", store, async () => ({ ok: false, reason: "limit" }));
  expect(result).toEqual({ ok: false, reason: "limit" });
  expect(saved).toEqual([]);
});

test("sends the text to OpenAI with the key in a header and the model and voice settings", async () => {
  let request: { url: string; init: RequestInit } | null = null;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    request = { url: String(url), init: init ?? {} };
    return new Response(MP3, { headers: { "Content-Type": "audio/mpeg" } });
  }) as typeof fetch;
  process.env.OPENAI_TTS_MODEL = "gpt-4o-mini-tts";

  const result = await synthesize("Step 2. Stir the cornstarch.");

  expect(result.ok).toBe(true);
  expect(request!.url).toBe("https://api.openai.com/v1/audio/speech");
  expect(request!.url).not.toContain("test-key");
  expect((request!.init.headers as Record<string, string>).Authorization).toBe("Bearer test-key");
  expect(JSON.parse(String(request!.init.body))).toEqual({
    model: "gpt-4o-mini-tts",
    voice: "alloy",
    input: "Step 2. Stir the cornstarch.",
    response_format: "mp3",
  });
});

test("turns OpenAI problems into friendly reasons", async () => {
  delete process.env.OPENAI_API_KEY;
  expect(await synthesize("hi")).toEqual({ ok: false, reason: "not_configured" });
  process.env.OPENAI_API_KEY = "test-key";

  globalThis.fetch = (async () => new Response("slow down", { status: 429 })) as typeof fetch;
  expect(await synthesize("hi")).toEqual({ ok: false, reason: "limit" });

  globalThis.fetch = (async () => new Response("oops", { status: 500 })) as typeof fetch;
  expect(await synthesize("hi")).toEqual({ ok: false, reason: "failed" });

  globalThis.fetch = (async () => new Response(new ArrayBuffer(0))) as typeof fetch;
  expect(await synthesize("hi")).toEqual({ ok: false, reason: "failed" });

  globalThis.fetch = (async () => {
    throw new TypeError("fetch failed");
  }) as typeof fetch;
  expect(await synthesize("hi")).toEqual({ ok: false, reason: "failed" });
});

test("splits instructions into steps, one per line, without the numbers", () => {
  expect(splitSteps("1. Slice the chicken.\n\n2) Stir the sauce.\r\n  Heat the oil.  \n")).toEqual([
    "Slice the chicken.",
    "Stir the sauce.",
    "Heat the oil.",
  ]);
  // A number that's part of the step stays.
  expect(splitSteps("2 eggs go in first.")).toEqual(["2 eggs go in first."]);
  expect(spokenStep(["Slice.", "Stir."], 1)).toBe("Step 2. Stir.");
});

test("understands voice commands, and ignores everything else", () => {
  expect(parseCommand("Next")).toBe("next");
  expect(parseCommand("next step please")).toBe("next");
  expect(parseCommand("go back")).toBe("back");
  expect(parseCommand("say that again")).toBe("repeat");
  expect(parseCommand("stop")).toBe("stop");
  expect(parseCommand("next, no wait, back")).toBe("back");
  expect(parseCommand("the onions are getting brown")).toBeNull();
  expect(parseCommand("context")).toBeNull();
});
