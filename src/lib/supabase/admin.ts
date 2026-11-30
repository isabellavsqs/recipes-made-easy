import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// A Supabase client with the secret key, which skips Row Level Security.
// Only for writes no user should be able to make themselves (the shared
// step audio cache, lib/tts.ts). Never use it to read a user's data: every
// user-facing read goes through lib/supabase/server.ts so RLS still applies.
//
// SUPABASE_SECRET_KEY lives only in .env.local and Vercel, never in GitHub
// and never with a NEXT_PUBLIC_ prefix. Returns null if it isn't set.
export function createAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
