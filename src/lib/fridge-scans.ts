// Server-only entry point for the saved fridge scan (see fridge-scans-core.ts).
// Uses the logged-in user's own session, so Row Level Security applies.
import "server-only";
import { requireUser } from "@/lib/auth";
import type { ScanResult } from "@/lib/gemini";
import { createClient } from "@/lib/supabase/server";
import { loadScan, saveScan } from "./fridge-scans-core";

export async function saveMyScan(userId: string, result: ScanResult): Promise<boolean> {
  return saveScan(await createClient(), userId, result);
}

export async function getMyLastScan(): Promise<string[]> {
  const user = await requireUser();
  return loadScan(await createClient(), user.id);
}
