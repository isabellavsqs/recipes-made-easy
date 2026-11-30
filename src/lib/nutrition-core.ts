// Recalculates one recipe's calories, protein, carbs and fat per serving
// (TEAM-PLAN.md feature 2) and saves them on the recipe.
//
// Used by the website when a user saves their own recipe (through
// "@/lib/nutrition", which is server-only) and by scripts/nutrition/load.mts
// for every recipe in the database, so both always use the same math.
// It takes the Supabase client as an argument: the website passes the
// logged-in user's client (Row Level Security applies), the script passes one
// made with the secret key.

import type { SupabaseClient } from "@supabase/supabase-js";
import { calculateRecipeNutrition, type IngredientNutrition } from "./nutrition-math.ts";
import { findFood, getFoods, type UsdaMatch } from "./usda-core.ts";

type IngredientRow = {
  quantity: number | null;
  unit: string | null;
  ingredient_id: number;
  ingredients: { name: string; created_by_user_id: string | null };
};

const NUTRITION_COLUMNS =
  "ingredient_id, kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g, grams_per_cup, grams_per_piece";

/** Empty nutrition: the page then says "not available yet". */
const NOT_AVAILABLE = {
  kcal_per_serving: null,
  protein_g_per_serving: null,
  carbs_g_per_serving: null,
  fat_g_per_serving: null,
  nutrition_skipped: [] as string[],
};

/**
 * Looks up ingredients we have never asked USDA about and saves the answer
 * in ingredient_nutrition (a row with no fdc_id means "no match", so we
 * don't ask again). Throws if USDA can't be reached.
 */
async function lookUpIngredients(
  supabase: SupabaseClient,
  ingredients: { id: number; name: string }[],
): Promise<void> {
  if (ingredients.length === 0) return;
  if (!process.env.USDA_API_KEY) throw new Error("USDA_API_KEY is not set");

  const found: { id: number; fdcId: number }[] = [];
  for (const ingredient of ingredients) {
    const food = await findFood(ingredient.name);
    if (food) found.push({ id: ingredient.id, fdcId: food.fdcId });
  }
  const details = new Map<number, UsdaMatch>();
  const ids = [...new Set(found.map((f) => f.fdcId))];
  for (let i = 0; i < ids.length; i += 20) {
    for (const d of await getFoods(ids.slice(i, i + 20))) details.set(d.fdc_id, d);
  }

  const rows = ingredients.map((ingredient) => {
    const fdcId = found.find((f) => f.id === ingredient.id)?.fdcId;
    const match = fdcId ? details.get(fdcId) : undefined;
    return { ingredient_id: ingredient.id, ...toRow(match ?? null), fetched_at: new Date().toISOString() };
  });
  const { error } = await supabase.from("ingredient_nutrition").upsert(rows);
  if (error) throw error;
}

/** A USDA match as an ingredient_nutrition row (all empty for "no match"). */
export function toRow(match: UsdaMatch | null) {
  return {
    fdc_id: match?.fdc_id ?? null,
    fdc_description: match?.fdc_description ?? null,
    kcal_per_100g: match?.kcal_per_100g ?? null,
    protein_g_per_100g: match?.protein_g_per_100g ?? null,
    carbs_g_per_100g: match?.carbs_g_per_100g ?? null,
    fat_g_per_100g: match?.fat_g_per_100g ?? null,
    grams_per_cup: match?.grams_per_cup ?? null,
    grams_per_piece: match?.grams_per_piece ?? null,
  };
}

/**
 * Recalculates a recipe and saves the result on it.
 * `lookUp` says which ingredients without saved nutrition may be looked up on
 * USDA: "custom" (the website: a user may only add nutrition for their own
 * custom ingredients) or "all" (the script).
 * If USDA can't be reached, the recipe's nutrition is emptied, so the page
 * says "not available yet" instead of showing old numbers; it is calculated
 * again the next time the recipe is saved or the script runs.
 * Returns "saved" or "not available".
 */
export async function recalculateRecipeNutrition(
  supabase: SupabaseClient,
  recipeId: number,
  lookUp: "custom" | "all",
): Promise<"saved" | "not available"> {
  const { data: recipe, error } = await supabase
    .from("recipes")
    .select("base_servings, recipe_ingredients (quantity, unit, ingredient_id, ingredients (name, created_by_user_id))")
    .eq("id", recipeId)
    .single();
  if (error) throw error;
  const lines = recipe.recipe_ingredients as unknown as IngredientRow[];

  const ingredientIds = lines.map((l) => l.ingredient_id);
  const loadNutrition = async () => {
    const { data, error: nutritionError } = await supabase
      .from("ingredient_nutrition")
      .select(NUTRITION_COLUMNS)
      .in("ingredient_id", ingredientIds);
    if (nutritionError) throw nutritionError;
    return new Map(data.map((row) => [row.ingredient_id as number, row as unknown as IngredientNutrition]));
  };

  let nutrition = await loadNutrition();
  const missing = lines
    .filter((l) => !nutrition.has(l.ingredient_id))
    .filter((l) => lookUp === "all" || l.ingredients.created_by_user_id !== null)
    .map((l) => ({ id: l.ingredient_id, name: l.ingredients.name }));

  let result: typeof NOT_AVAILABLE | ReturnType<typeof calculateRecipeNutrition> = NOT_AVAILABLE;
  let status: "saved" | "not available" = "not available";
  try {
    await lookUpIngredients(supabase, missing);
    if (missing.length) nutrition = await loadNutrition();
    result = calculateRecipeNutrition(
      lines.map((l) => ({
        name: l.ingredients.name,
        quantity: l.quantity,
        unit: l.unit,
        nutrition: nutrition.get(l.ingredient_id) ?? null,
      })),
      recipe.base_servings,
    );
    status = "saved";
  } catch (e) {
    console.error(`Nutrition for recipe ${recipeId} is not available yet:`, e);
  }

  const { error: updateError } = await supabase.from("recipes").update(result).eq("id", recipeId);
  if (updateError) throw updateError;
  return status;
}
