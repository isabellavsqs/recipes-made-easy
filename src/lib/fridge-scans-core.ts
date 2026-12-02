// Saves the foods from a user's latest photo scan (migration 010), so they
// can use the list again without another Gemini request. Never the photos.
//
// App code imports this through "@/lib/fridge-scans" (server-only). The
// database is passed in, so tests/fridge-scans.spec.ts can use a fake one.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ScanResult } from "@/lib/gemini-core";
import { cleanFridge } from "@/lib/suggestion";

// Saves a successful scan. One row per user, so a new scan replaces the old
// one. A scan that failed or found no food keeps the list saved before. If
// saving fails, the user still gets their foods: it's only logged.
export async function saveScan(db: SupabaseClient, userId: string, result: ScanResult): Promise<boolean> {
  if (!result.ok || result.foods.length === 0) return false;
  try {
    const { error } = await db
      .from("fridge_scans")
      .upsert(
        { user_id: userId, foods: result.foods, scanned_at: new Date().toISOString() },
        { onConflict: "user_id" },
      );
    if (error) throw error;
    return true;
  } catch (error) {
    console.error("Fridge scan could not be saved:", error);
    return false;
  }
}

// The foods from the user's latest scan, or an empty list if there is none.
// Single Dish works without it, so a problem here is only logged.
export async function loadScan(db: SupabaseClient, userId: string): Promise<string[]> {
  try {
    const { data, error } = await db.from("fridge_scans").select("foods").eq("user_id", userId).maybeSingle();
    if (error) throw error;
    return cleanFridge((data?.foods as string[] | undefined) ?? []);
  } catch (error) {
    console.error("Last fridge scan could not be loaded:", error);
    return [];
  }
}
