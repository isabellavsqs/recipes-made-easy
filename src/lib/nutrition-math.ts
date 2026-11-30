// Nutrition math for TEAM-PLAN.md feature 2 (USDA FoodData Central).
// Pure functions only: no database, no network. They take what we stored
// about each ingredient (per 100 g) and the recipe's amounts, and return
// calories, protein, carbs and fat per serving.

/** What we stored about one ingredient (a row of ingredient_nutrition). */
export type IngredientNutrition = {
  kcal_per_100g: number | null;
  protein_g_per_100g: number | null;
  carbs_g_per_100g: number | null;
  fat_g_per_100g: number | null;
  grams_per_cup: number | null;
  grams_per_piece: number | null;
};

/** One line of a recipe, with the nutrition we found for it (null = no USDA match). */
export type RecipeLine = {
  name: string;
  quantity: number | null;
  unit: string | null;
  nutrition: IngredientNutrition | null;
};

export type NutritionResult = {
  kcal_per_serving: number;
  protein_g_per_serving: number;
  carbs_g_per_serving: number;
  fat_g_per_serving: number;
  /** Ingredients that added nothing, e.g. ["salt", "bay leaf"]. */
  nutrition_skipped: string[];
};

// Units that are already a weight: how many grams in one of them.
const GRAMS_PER_WEIGHT_UNIT: Record<string, number> = {
  g: 1,
  gram: 1,
  grams: 1,
  kg: 1000,
  oz: 28.3495,
  lb: 453.592,
  lbs: 453.592,
};

// Units that are a volume: what part of a cup one of them is.
const CUPS_PER_VOLUME_UNIT: Record<string, number> = {
  cup: 1,
  cups: 1,
  tbsp: 1 / 16,
  tsp: 1 / 48,
  pinch: 1 / 768, // 1/16 tsp
  dash: 1 / 384, // 1/8 tsp
};

const ML_PER_CUP = 236.588;

// Units that mean "one whole item", so grams_per_piece applies.
// Units like "handful", "bunch", "can" or "head" are left out on purpose:
// their size varies too much, so those ingredients are listed as skipped.
const PIECE_UNITS = new Set([
  "",
  "piece",
  "pieces",
  "clove",
  "cloves",
  "fillet",
  "fillets",
]);

/**
 * Turns an amount into grams, or returns null if we can't.
 * Example: 2 cups of rice with grams_per_cup 185 → 370.
 */
export function toGrams(
  quantity: number | null,
  unit: string | null,
  nutrition: Pick<IngredientNutrition, "grams_per_cup" | "grams_per_piece">,
): number | null {
  if (quantity == null || !(quantity > 0)) return null; // "salt to taste"
  const u = (unit ?? "").trim().toLowerCase();

  if (u in GRAMS_PER_WEIGHT_UNIT) return quantity * GRAMS_PER_WEIGHT_UNIT[u];

  if (u in CUPS_PER_VOLUME_UNIT) {
    if (!nutrition.grams_per_cup) return null;
    return quantity * CUPS_PER_VOLUME_UNIT[u] * nutrition.grams_per_cup;
  }

  if (u === "ml") {
    // Use the ingredient's own weight per cup when we know it; otherwise
    // treat it like water (1 ml weighs about 1 g), which is close for
    // broth, milk, juice and most liquids measured in ml.
    return nutrition.grams_per_cup
      ? (quantity / ML_PER_CUP) * nutrition.grams_per_cup
      : quantity;
  }

  if (PIECE_UNITS.has(u)) {
    if (!nutrition.grams_per_piece) return null;
    return quantity * nutrition.grams_per_piece;
  }

  return null;
}

/**
 * USDA sometimes has protein, carbs and fat but no calories.
 * TEAM-PLAN.md: calories = protein × 4 + carbs × 4 + fat × 9.
 */
export function kcalPer100g(n: IngredientNutrition): number | null {
  if (n.kcal_per_100g != null) return n.kcal_per_100g;
  if (n.protein_g_per_100g == null && n.carbs_g_per_100g == null && n.fat_g_per_100g == null) {
    return null;
  }
  return (n.protein_g_per_100g ?? 0) * 4 + (n.carbs_g_per_100g ?? 0) * 4 + (n.fat_g_per_100g ?? 0) * 9;
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/**
 * Adds up every ingredient, then divides by the recipe's servings.
 * Ingredients we can't count add nothing and are named in nutrition_skipped.
 */
export function calculateRecipeNutrition(lines: RecipeLine[], baseServings: number): NutritionResult {
  if (!(baseServings > 0)) throw new Error("baseServings must be more than 0");

  let kcal = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  const skipped: string[] = [];

  for (const line of lines) {
    const n = line.nutrition;
    const kcal100 = n ? kcalPer100g(n) : null;
    const grams = n ? toGrams(line.quantity, line.unit, n) : null;

    if (!n || kcal100 == null || grams == null) {
      if (!skipped.includes(line.name)) skipped.push(line.name);
      continue;
    }

    const factor = grams / 100;
    kcal += kcal100 * factor;
    protein += (n.protein_g_per_100g ?? 0) * factor;
    carbs += (n.carbs_g_per_100g ?? 0) * factor;
    fat += (n.fat_g_per_100g ?? 0) * factor;
  }

  return {
    kcal_per_serving: Math.round(kcal / baseServings),
    protein_g_per_serving: round1(protein / baseServings),
    carbs_g_per_serving: round1(carbs / baseServings),
    fat_g_per_serving: round1(fat / baseServings),
    nutrition_skipped: skipped,
  };
}
