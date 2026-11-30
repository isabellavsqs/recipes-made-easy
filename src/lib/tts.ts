// Server-only entry point for the text-to-speech code (see tts-core.ts).
// Importing this from a browser component fails the build, so the OpenAI
// key and the Supabase secret key stay private.
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AudioStore } from "./tts-core";

export * from "./tts-core";

const BUCKET = "step-audio";

// Saved audio lives in the private "step-audio" storage bucket, with one row
// per file in the step_audio table (migration 009). Only our server can
// write either one, using the Supabase secret key, so no user can replace
// the audio other users hear. Returns null if the secret key isn't set: the
// steps are still read aloud, just not saved.
export function supabaseAudioStore(): AudioStore | null {
  const supabase = createAdminClient();
  if (!supabase) return null;

  return {
    async load(key) {
      const { data: row } = await supabase
        .from("step_audio")
        .select("storage_path")
        .eq("text_hash", key)
        .maybeSingle();
      if (!row) return null;
      const { data: file } = await supabase.storage.from(BUCKET).download(row.storage_path);
      return file ? await file.arrayBuffer() : null;
    },

    async save({ key, text, model, voice, audio }) {
      const path = `${key}.mp3`;
      const upload = await supabase.storage
        .from(BUCKET)
        .upload(path, audio, { contentType: "audio/mpeg", upsert: true });
      if (upload.error) throw upload.error;

      // Two users opening the same step at once both save it; the second
      // insert is simply ignored.
      const { error } = await supabase.from("step_audio").upsert(
        { text_hash: key, storage_path: path, model, voice, char_count: text.length, bytes: audio.byteLength },
        { onConflict: "text_hash", ignoreDuplicates: true },
      );
      if (error) throw error;
    },
  };
}
