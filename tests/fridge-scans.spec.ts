import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadScan, saveScan } from "../src/lib/fridge-scans-core";

// What our app saves from a photo scan (TEAM-PLAN.md feature 3, migration
// 010). Gemini's answer and the database are both fake, so it needs no
// browser, Supabase or Gemini key.

type Row = { user_id: string; foods: string[]; scanned_at: string };

// A pretend fridge_scans table. Like the real one, user_id is the primary
// key: an upsert on user_id replaces that user's row.
function fakeDatabase({ broken = false } = {}) {
  const rows = new Map<string, Row>();
  const error = broken ? { message: "relation fridge_scans does not exist" } : null;
  const db = {
    from(table: string) {
      expect(table).toBe("fridge_scans");
      return {
        async upsert(row: Row, options: { onConflict: string }) {
          expect(options.onConflict).toBe("user_id");
          if (!broken) rows.set(row.user_id, row);
          return { error };
        },
        select: () => ({
          eq: (_column: string, userId: string) => ({
            maybeSingle: async () => ({ data: broken ? null : (rows.get(userId) ?? null), error }),
          }),
        }),
      };
    },
  };
  return { db: db as unknown as SupabaseClient, rows };
}

test("a new scan replaces my last one, and other users keep theirs", async () => {
  const { db, rows } = fakeDatabase();
  await saveScan(db, "austin", { ok: true, foods: ["onion", "rice"] });
  await saveScan(db, "karim", { ok: true, foods: ["eggs"] });
  await saveScan(db, "austin", { ok: true, foods: ["chicken thighs", "milk"] });

  expect(await loadScan(db, "austin")).toEqual(["chicken thighs", "milk"]);
  expect(await loadScan(db, "karim")).toEqual(["eggs"]);
  expect(rows.size).toBe(2);
  // Only the list is saved, never the photos.
  expect(Object.keys(rows.get("austin")!).sort()).toEqual(["foods", "scanned_at", "user_id"]);
});

test("a scan that fails or finds no food keeps the list I had", async () => {
  const { db } = fakeDatabase();
  await saveScan(db, "austin", { ok: true, foods: ["onion", "rice"] });
  expect(await saveScan(db, "austin", { ok: true, foods: [] })).toBe(false);
  expect(await saveScan(db, "austin", { ok: false, reason: "limit" })).toBe(false);
  expect(await loadScan(db, "austin")).toEqual(["onion", "rice"]);
});

test("if the database fails, scanning and Single Dish don't crash", async () => {
  const { db } = fakeDatabase({ broken: true });
  expect(await saveScan(db, "austin", { ok: true, foods: ["onion"] })).toBe(false);
  expect(await loadScan(db, "austin")).toEqual([]);
});

test("someone who never scanned has no saved list", async () => {
  expect(await loadScan(fakeDatabase().db, "new user")).toEqual([]);
});
