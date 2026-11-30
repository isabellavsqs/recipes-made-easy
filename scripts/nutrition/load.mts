// Step 2 of the nutrition import (TEAM-PLAN.md §3, feature 2).
// 1. Saves the USDA match of every shared ingredient (from matches.json,
//    made by match.mts) in the ingredient_nutrition table.
// 2. Recalculates calories, protein, carbs and fat per serving for every
//    recipe in the database: the shared library and users' own recipes.
//    Ingredients that still have no saved nutrition (users' custom ones, or
//    shared ones added after match.mts ran) are looked up on USDA once.
//
// Safe to run again: rows are replaced, never duplicated. Run it after
// migration 007, and once more after new shared recipes are loaded.
// It needs the Supabase secret key, so only Isabella runs it.
//
// Run with (Node 22 or newer):
//   node --env-file=.env.local scripts/nutrition/load.mts
// .env.local needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY and USDA_API_KEY.

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { recalculateRecipeNutrition, toRow } from "../../src/lib/nutrition-core.ts";
import type { UsdaMatch } from "../../src/lib/usda-core.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env.local");
if (!process.env.USDA_API_KEY) console.warn("USDA_API_KEY is not set: ingredients not in matches.json will be skipped.");

// The secret key skips Row Level Security, so this script can write the
// shared ingredients and every user's recipes. Never use it in the website.
const supabase = createClient(url, secret, { auth: { persistSession: false } });

// 1. Shared ingredients → ingredient_nutrition
const matches: Record<string, UsdaMatch | null> = JSON.parse(
  readFileSync(new URL("./matches.json", import.meta.url), "utf8"),
);
const { data: shared, error } = await supabase
  .from("ingredients")
  .select("id, name")
  .is("created_by_user_id", null);
if (error) throw error;

const rows = shared
  .filter((i) => i.name.trim().toLowerCase() in matches)
  .map((i) => ({ ingredient_id: i.id, ...toRow(matches[i.name.trim().toLowerCase()]) }));
for (let i = 0; i < rows.length; i += 500) {
  const { error: upsertError } = await supabase.from("ingredient_nutrition").upsert(rows.slice(i, i + 500));
  if (upsertError) throw upsertError;
}
const matched = rows.filter((r) => r.fdc_id !== null).length;
console.log(`Saved nutrition for ${rows.length} shared ingredients (${matched} with a USDA match).`);

// 2. Every recipe → per-serving nutrition
const recipeIds: number[] = [];
for (let from = 0; ; from += 1000) {
  const { data, error: listError } = await supabase.from("recipes").select("id").order("id").range(from, from + 999);
  if (listError) throw listError;
  recipeIds.push(...data.map((r) => r.id as number));
  if (data.length < 1000) break;
}

let saved = 0;
for (const id of recipeIds) {
  if ((await recalculateRecipeNutrition(supabase, id, "all")) === "saved") saved++;
}
console.log(`Calculated nutrition for ${saved} of ${recipeIds.length} recipes.`);
if (saved < recipeIds.length) console.log("The others say 'not available yet'. Run this script again later.");
