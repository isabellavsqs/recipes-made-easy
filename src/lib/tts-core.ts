// Reading steps aloud (TEAM-PLAN.md feature 4): our server sends the text to
// OpenAI's text-to-speech API and saves the MP3, so each step is only paid
// for once. Every later request for the same text, by any user, is served
// from the saved copy.
//
// App code imports this through "@/lib/tts", which is marked server-only so
// OPENAI_API_KEY never reaches the browser. This file has no such marker
// only so tests/tts.spec.ts can run it without the app or any keys.
import { createHash } from "node:crypto";

// Both are settings, so we can switch voice or model without a code change.
export const DEFAULT_MODEL = "tts-1";
export const DEFAULT_VOICE = "alloy";

export const ttsSettings = () => ({
  model: process.env.OPENAI_TTS_MODEL || DEFAULT_MODEL,
  voice: process.env.OPENAI_TTS_VOICE || DEFAULT_VOICE,
});

export type Failure = "not_configured" | "limit" | "failed";
export type SpeechResult = { ok: true; audio: ArrayBuffer } | { ok: false; reason: Failure };

// One request to OpenAI: text in, MP3 out.
export async function synthesize(text: string): Promise<SpeechResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return { ok: false, reason: "not_configured" };
  const { model, voice } = ttsSettings();

  let response: Response;
  try {
    response = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, voice, input: text, response_format: "mp3" }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return { ok: false, reason: "failed" };
  }

  // 429 is both "too many requests" and "out of credit" at OpenAI.
  if (response.status === 429) return { ok: false, reason: "limit" };
  if (!response.ok) return { ok: false, reason: "failed" };

  const audio = await response.arrayBuffer().catch(() => null);
  if (!audio || audio.byteLength === 0) return { ok: false, reason: "failed" };
  return { ok: true, audio };
}

// The saved copy is found by a fingerprint of the exact text, model and
// voice. If a user edits a step, or we change the voice, the fingerprint
// changes and new audio is made; old copies are never served for new text.
export function audioKey(text: string, model: string, voice: string): string {
  return createHash("sha256").update(`${model}\n${voice}\n${text}`).digest("hex");
}

// Where saved audio lives (Supabase in the app, a Map in the tests).
export type AudioStore = {
  load(key: string): Promise<ArrayBuffer | null>;
  save(entry: { key: string; text: string; model: string; voice: string; audio: ArrayBuffer }): Promise<void>;
};

export type StepAudio =
  | { ok: true; audio: ArrayBuffer; cached: boolean }
  | { ok: false; reason: Failure };

// The saved copy if there is one; otherwise asks OpenAI and saves the
// answer. If saving fails (or there is no store), the user still hears the
// step: only the next request pays again.
export async function getOrCreateAudio(
  text: string,
  store: AudioStore | null,
  speak: (text: string) => Promise<SpeechResult> = synthesize,
): Promise<StepAudio> {
  const { model, voice } = ttsSettings();
  const key = audioKey(text, model, voice);

  const saved = await store?.load(key).catch(() => null);
  if (saved) return { ok: true, audio: saved, cached: true };

  const result = await speak(text);
  if (!result.ok) return result;

  await store?.save({ key, text, model, voice, audio: result.audio }).catch((error) => {
    console.error("Couldn't save step audio", error);
  });
  return { ok: true, audio: result.audio, cached: false };
}
