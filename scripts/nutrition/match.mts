// Step 1 of the nutrition import (TEAM-PLAN.md §3, feature 2).
// Finds the USDA food for every shared ingredient (from the two seed files)
// and saves its nutrients and portion weights in scripts/nutrition/matches.json.
// That file is kept in git, so it can be reviewed, and so the database script
// never has to ask USDA again.
//
// Safe to run again: ingredients already in matches.json are skipped, so it
// only asks USDA about new ones. It saves after every 20 ingredients, and
// stops before the key runs out of requests for the hour (USDA blocks the
// key for an hour if it goes over); run it again later to finish.
//
// Run with (Node 22 or newer, USDA_API_KEY in your environment):
//   node --env-file=.env.local scripts/nutrition/match.mts

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import * as usda from "../../src/lib/usda-core.ts";
import { GRAMS_PER_PIECE } from "../../src/lib/usda-overrides.ts";

type SeedRecipe = { ingredients: [number | null, string | null, string][] };
const seed = (file: string): SeedRecipe[] =>
  JSON.parse(readFileSync(new URL(`../../supabase/seed/${file}`, import.meta.url), "utf8"));

// Every ingredient name used by the shared recipes, lowercase, once each.
const names = [
  ...new Set(
    [...seed("library.json"), ...seed("themealdb.json")].flatMap((r) =>
      r.ingredients.map(([, , name]) => name.trim().toLowerCase()),
    ),
  ),
].sort();

// matches.json: ingredient name → the USDA food we picked, or null for "no match".
const out = new URL("./matches.json", import.meta.url);
const matches: Record<string, usda.UsdaMatch | null> = existsSync(out)
  ? JSON.parse(readFileSync(out, "utf8"))
  : {};
const save = () => {
  const sorted = Object.fromEntries(Object.entries(matches).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(out, JSON.stringify(sorted, null, 1) + "\n");
};

const KEEP_SPARE = 50; // stop with this many requests still left this hour
const todo = names.filter((n) => !(n in matches));
console.log(`${names.length} ingredients, ${todo.length} not looked up yet`);

let requests = 0;
let stoppedEarly = false;
for (let i = 0; i < todo.length && !stoppedEarly; i += 20) {
  const batch = todo.slice(i, i + 20);

  // 1. Search: the USDA food for each ingredient (0 to 2 requests each).
  const found: { name: string; fdcId: number }[] = [];
  for (const name of batch) {
    if (usda.usdaRequestsLeft != null && usda.usdaRequestsLeft < KEEP_SPARE) {
      stoppedEarly = true;
      break;
    }
    const food = await usda.findFood(name, () => requests++);
    if (food) found.push({ name, fdcId: food.fdcId });
    else matches[name] = null;
    await new Promise((r) => setTimeout(r, 100)); // be gentle with a free service
  }

  // 2. Details: nutrients and portion weights for this batch, in one request.
  const ids = [...new Set(found.map((f) => f.fdcId))];
  const details = new Map((await usda.getFoods(ids)).map((d) => [d.fdc_id, d]));
  if (ids.length) requests++;
  for (const { name, fdcId } of found) matches[name] = withPieceWeight(name, details.get(fdcId) ?? null);

  save();
  console.log(`  ${Object.keys(matches).length} of ${names.length} done (${usda.usdaRequestsLeft} requests left this hour)`);
}

// --refresh: read the nutrients and portion weights again for every food
// already matched (20 per request), e.g. after improving how portions are
// read. The matches themselves don't change.
if (process.argv.includes("--refresh")) {
  const ids = [...new Set(Object.values(matches).flatMap((m) => (m ? [m.fdc_id] : [])))];
  const details = new Map<number, usda.UsdaMatch>();
  for (let i = 0; i < ids.length; i += 20) {
    for (const d of await usda.getFoods(ids.slice(i, i + 20))) details.set(d.fdc_id, d);
    requests++;
  }
  for (const [name, m] of Object.entries(matches)) {
    if (m) matches[name] = withPieceWeight(name, details.get(m.fdc_id) ?? m);
  }
  save();
  console.log(`Refreshed ${ids.length} USDA foods.`);
}

/** Applies a hand-picked piece weight from usda-overrides.ts, if there is one. */
function withPieceWeight(name: string, match: usda.UsdaMatch | null): usda.UsdaMatch | null {
  const grams = GRAMS_PER_PIECE[name];
  return match && grams ? { ...match, grams_per_piece: grams } : match;
}

const matched = Object.values(matches).filter(Boolean).length;
console.log(
  `${requests} requests. ${matched} of ${Object.keys(matches).length} ingredients matched.` +
    (stoppedEarly ? " Stopped early to stay under USDA's hourly limit: run again later for the rest." : ""),
);
