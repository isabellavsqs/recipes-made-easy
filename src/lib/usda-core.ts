// USDA FoodData Central lookups (TEAM-PLAN.md feature 2).
// Finds the USDA food that matches an ingredient name, then reads its
// calories, protein, carbs and fat per 100 g, plus how much one cup and one
// piece weigh. The data is in the public domain; recipe pages credit USDA.
//
// App code imports this through "@/lib/usda", which is marked server-only so
// USDA_API_KEY never reaches the browser. This file has no such marker only
// so scripts and tests can run it without the app.

import type { IngredientNutrition } from "./nutrition-math";
import { findOverride, findSynonym } from "./usda-overrides.ts";

const API = "https://api.nal.usda.gov/fdc/v1";

// We prefer "SR Legacy" foods: in our check, "Foundation" foods had no value
// in the standard calories field (TEAM-PLAN.md §3).
const DATA_TYPE = "SR Legacy";

// USDA's nutrient ids.
const KCAL = 1008;
const PROTEIN = 1003;
const FAT = 1004;
const CARBS = 1005;

export type UsdaFood = {
  fdcId: number;
  description: string;
};

export type UsdaMatch = IngredientNutrition & {
  fdc_id: number;
  fdc_description: string;
};

export class UsdaError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

/** How many requests USDA says we have left this hour (null until the first answer). */
export let usdaRequestsLeft: number | null = null;

async function usdaFetch(path: string, init?: RequestInit): Promise<unknown> {
  const key = process.env.USDA_API_KEY ?? "";
  // USDA is sometimes briefly busy (503): wait a little and try again, up to 3 times.
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${API}${path}`, {
      ...init,
      headers: { "X-Api-Key": key, "Content-Type": "application/json", ...init?.headers },
    });
    const left = Number(res.headers.get("x-ratelimit-remaining"));
    if (res.headers.has("x-ratelimit-remaining") && Number.isFinite(left)) usdaRequestsLeft = left;
    if (res.ok) return res.json();
    if (res.status >= 500 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      continue;
    }
    throw new UsdaError(`USDA answered ${res.status}`, res.status);
  }
}

// ---------------------------------------------------------------------------
// Picking the best match (pure, so it is easy to test)
// ---------------------------------------------------------------------------

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // "jalapeño" → "jalapeno"
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);

// "onions" and "onion", "tomatoes" and "tomato" count as the same word.
const singular = (w: string) =>
  w.endsWith("oes") ? w.slice(0, -2) : w.endsWith("ies") ? w.slice(0, -3) + "y" : w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;

const sameWords = (a: string[], b: string[]) =>
  a.length === b.length && a.every((w, i) => singular(w) === singular(b[i]));

// Foods that are almost never what a recipe means by a plain ingredient.
const UNLIKELY = /\b(fast foods?|restaurant|snacks?|babyfood|infant formula|candies)\b/i;
// A brand name in capitals at the start, e.g. "DENNY'S, onion rings".
// "McDONALD'S" counts too.
const BRAND = /^(Mc)?[A-Z][A-Z'&.\- ]{2,}(,|\s)/;
// Special versions: a recipe that says "parmesan" means the regular one.
const SPECIAL_VERSION =
  /\b(reduced|low|lowfat|fat.?free|nonfat|light|lite|imitation|substitute|roll|deli|breaded|prepackaged|clarified|glutinous)\b/i;

/**
 * Scores how well a USDA food matches an ingredient name. 0 means "not a match".
 * Rule 1 (the recipe's name should be right): the part before the first
 * comma ("Onions" in "Onions, raw") equal to the name scores highest.
 * Rule 2: every word of the name must appear somewhere in the description.
 * Then raw or uncooked foods are preferred, because recipes list ingredients
 * before cooking, and brands, snacks and fast food are pushed down.
 */
export function matchScore(ingredient: string, description: string): number {
  const name = words(ingredient);
  if (name.length === 0) return 0;
  const desc = words(description);
  const descSingular = new Set(desc.map(singular));
  if (!name.every((w) => descSingular.has(singular(w)))) return 0;

  let score = 10;
  const head = words(description.split(",")[0]);
  if (sameWords(head, name)) score += 100;
  else if (head.length > 0 && name.includes(head[0])) score += 20; // "Chicken, ... breast"

  if (/\braw\b/i.test(description)) score += 15;
  if (/\b(uncooked|dry|dried)\b/i.test(description)) score += 5;
  if (/\bwhole\b/i.test(description)) score += 10; // "Egg, whole, raw" over "Egg, white"
  if (UNLIKELY.test(description) || BRAND.test(description)) score -= 60;
  if (SPECIAL_VERSION.test(description)) score -= 30;
  // Shorter descriptions are usually the plain, everyday version.
  score -= Math.min(description.split(",").length, 8);
  return Math.max(score, 0);
}

/** The best USDA food for an ingredient, or null if none matches. */
export function pickBestMatch(ingredient: string, foods: UsdaFood[]): UsdaFood | null {
  let best: UsdaFood | null = null;
  let bestScore = 0;
  for (const food of foods) {
    const s = matchScore(ingredient, food.description);
    if (s > bestScore) {
      best = food;
      bestScore = s;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Reading nutrients and portion weights from a USDA food (pure)
// ---------------------------------------------------------------------------

type UsdaFoodDetails = {
  fdcId: number;
  description: string;
  foodNutrients?: { nutrient?: { id?: number }; amount?: number }[];
  foodPortions?: { amount?: number; modifier?: string; gramWeight?: number }[];
};

const CUPS_PER_PORTION: [RegExp, number][] = [
  [/^cups?\b/i, 1],
  [/^fl oz\b/i, 1 / 8], // wine, syrups and other liquids often only have this one
  [/^(tbsp|tablespoons?)\b/i, 1 / 16],
  [/^(tsp|teaspoons?)\b/i, 1 / 48],
];

// Portion names that mean "one item", best first.
const PIECE_PORTIONS = [/^medium\b/i, /^cloves?\b/i, /^(whole|large)\b/i, /^(fillet|piece|item|egg|fruit)\b/i, /^small\b/i];
// Portions that are a measure or a pack, not one item ("cup", "oz",
// "package": bacon's first portion is a 442 g package, not a slice).
const MEASURE =
  /^(cups?|fl oz|tbsp|tablespoons?|tsp|teaspoons?|oz|ounces?|lbs?|pounds?|g|grams?|ml|serving|nlea serving|portion|package|pkg|container|can|jar|box|bag|bottle)\b/i;

export function readFoodDetails(food: UsdaFoodDetails): UsdaMatch {
  const amount = (id: number) => food.foodNutrients?.find((n) => n.nutrient?.id === id)?.amount ?? null;

  const portions = (food.foodPortions ?? []).filter(
    (p) => p.modifier && p.gramWeight && p.gramWeight > 0 && (p.amount ?? 1) > 0,
  );
  // grams in one portion, e.g. "3 cloves = 9 g" → 3 g per clove.
  const gramsEach = (p: (typeof portions)[number]) => p.gramWeight! / (p.amount ?? 1);

  let gramsPerCup: number | null = null;
  for (const [pattern, cups] of CUPS_PER_PORTION) {
    const p = portions.find((x) => pattern.test(x.modifier!));
    if (p) {
      gramsPerCup = gramsEach(p) / cups;
      break;
    }
  }

  // One item: the portion names above first, then any portion that names an
  // item, a medium one if there is one. USDA's names vary a lot ("thigh,
  // bone and skin removed", "slice", "pepper", "1 eggplant, peeled"), and
  // without this, "4 chicken thighs" or "2 potatoes" couldn't be counted.
  const items = portions.filter((x) => !MEASURE.test(x.modifier!.trim()));
  const piece =
    PIECE_PORTIONS.map((pattern) => portions.find((x) => pattern.test(x.modifier!))).find(Boolean) ??
    items.find((x) => /\bmedium\b/i.test(x.modifier!)) ??
    items[0];
  const gramsPerPiece = piece ? gramsEach(piece) : null;

  const round = (x: number | null) => (x == null ? null : Math.round(x * 100) / 100);
  return {
    fdc_id: food.fdcId,
    fdc_description: food.description,
    kcal_per_100g: amount(KCAL),
    protein_g_per_100g: amount(PROTEIN),
    carbs_g_per_100g: amount(CARBS),
    fat_g_per_100g: amount(FAT),
    grams_per_cup: round(gramsPerCup),
    grams_per_piece: round(gramsPerPiece),
  };
}

// ---------------------------------------------------------------------------
// Calls to USDA
// ---------------------------------------------------------------------------

/** Up to 50 SR Legacy foods for a search word. One request. */
export async function searchFoods(query: string): Promise<UsdaFood[]> {
  const params = new URLSearchParams({ query, dataType: DATA_TYPE, pageSize: "50" });
  const body = (await usdaFetch(`/foods/search?${params}`)) as { foods?: UsdaFood[] };
  return (body.foods ?? []).map((f) => ({ fdcId: f.fdcId, description: f.description }));
}

/** Nutrients and portions for up to 20 foods. One request. */
export async function getFoods(fdcIds: number[]): Promise<UsdaMatch[]> {
  if (fdcIds.length === 0) return [];
  if (fdcIds.length > 20) throw new Error("USDA accepts at most 20 foods per request");
  const body = (await usdaFetch(`/foods`, {
    method: "POST",
    body: JSON.stringify({ fdcIds, nutrients: [203, 204, 205, 208] }),
  })) as UsdaFoodDetails[];
  return body.map(readFoodDetails);
}

/**
 * Finds the USDA food for one ingredient, in three levels:
 * 1. a match chosen by hand in usda-overrides.ts (no request at all),
 * 2. a search for the name, scored by the rules above,
 * 3. if nothing scores well, a second search with "raw" added (USDA's own
 *    ranking often puts snacks and brands first).
 * Returns the food, or null if there is no match.
 */
export async function findFood(ingredient: string, onRequest?: () => void): Promise<UsdaFood | null> {
  const override = findOverride(ingredient);
  if (override) return { fdcId: override.fdcId, description: override.usda };
  // A synonym replaces the name we search for and score against.
  ingredient = findSynonym(ingredient) ?? ingredient;

  onRequest?.();
  const first = pickBestMatch(ingredient, await searchFoods(ingredient));
  if (first && matchScore(ingredient, first.description) >= 100) return first;
  onRequest?.();
  const second = pickBestMatch(ingredient, await searchFoods(`${ingredient} raw`));
  const candidates = [first, second].filter((f): f is UsdaFood => f !== null);
  return pickBestMatch(ingredient, candidates);
}
