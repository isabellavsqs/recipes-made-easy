import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { calculateRecipeNutrition } from "../src/lib/nutrition-math.ts";
import { recalculateRecipeNutrition } from "../src/lib/nutrition-core.ts";
import { scaleAmount } from "../src/lib/servings.ts";
import { newEmail, signUp } from "./helpers";

// Test 2 (TEAM-PLAN.md §5, Bhavya): nutrition facts from USDA.
//
// Given a recipe uses 200 g of rice for 4 servings and USDA says rice has
// 300 kcal per 100 g, so the whole recipe has 600 kcal and its page shows
// 150 kcal per serving, when the servings are changed with the + button
// (from 4 to 5), then the rice changes from 200 g to 250 g and the kcal per
// serving stays 150.
//
// USDA's answer is fixed inside the test (we test what our app does with it,
// not USDA), so the first test runs our server code with a fake USDA and a
// fake database. The second test checks the same thing on the real page.

const realFetch = globalThis.fetch;
const realKey = process.env.USDA_API_KEY;

test.afterEach(() => {
  globalThis.fetch = realFetch;
  if (realKey === undefined) delete process.env.USDA_API_KEY;
  else process.env.USDA_API_KEY = realKey;
});

// A fake USDA that says rice has 300 kcal per 100 g and 1 cup weighs 185 g.
function fakeUsda() {
  const calls: string[] = [];
  globalThis.fetch = (async (url: string | URL) => {
    const path = String(url);
    calls.push(path);
    const body = path.includes("/foods/search")
      ? { foods: [{ fdcId: 1, description: "Rice, white, long-grain, regular, raw" }] }
      : [
          {
            fdcId: 169756, // our hand-picked match for "rice" (usda-overrides.ts)
            description: "Rice, white, long-grain, regular, raw, unenriched",
            foodNutrients: [
              { nutrient: { id: 1008 }, amount: 300 }, // kcal
              { nutrient: { id: 1003 }, amount: 6 }, // protein
              { nutrient: { id: 1005 }, amount: 66 }, // carbs
              { nutrient: { id: 1004 }, amount: 1 }, // fat
            ],
            foodPortions: [{ amount: 1, modifier: "cup", gramWeight: 185 }],
          },
        ];
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  return calls;
}

// A fake database with one recipe: 200 g of rice for 4 servings. The rice is
// the user's own ingredient with no saved nutrition yet, so the code has to
// ask USDA, save the answer, then calculate.
function fakeDatabase() {
  const db = {
    savedNutrition: [] as Record<string, unknown>[],
    savedRecipe: null as Record<string, unknown> | null,
  };
  const recipe = {
    base_servings: 4,
    recipe_ingredients: [
      { quantity: 200, unit: "g", ingredient_id: 7, ingredients: { name: "rice", created_by_user_id: "me" } },
    ],
  };
  const from = (table: string) => ({
    select: () => ({
      eq: () => ({ single: async () => ({ data: recipe, error: null }) }),
      in: async () => ({ data: table === "ingredient_nutrition" ? db.savedNutrition : [], error: null }),
    }),
    upsert: async (rows: Record<string, unknown>[]) => {
      db.savedNutrition.push(...rows);
      return { error: null };
    },
    update: (values: Record<string, unknown>) => ({
      eq: async () => {
        db.savedRecipe = values;
        return { error: null };
      },
    }),
  });
  return { client: { from } as unknown as SupabaseClient, db };
}

test("USDA says rice is 300 kcal per 100 g: 200 g for 4 servings saves 150 kcal per serving", async () => {
  process.env.USDA_API_KEY = "test-key";
  const usdaCalls = fakeUsda();
  const { client, db } = fakeDatabase();

  expect(await recalculateRecipeNutrition(client, 1, "custom")).toBe("saved");

  // USDA's answer for rice is saved, so it is never asked again.
  expect(db.savedNutrition).toHaveLength(1);
  expect(db.savedNutrition[0]).toMatchObject({ ingredient_id: 7, kcal_per_100g: 300, grams_per_cup: 185 });
  expect(usdaCalls).toHaveLength(1); // "rice" has a hand-picked match, so no search was needed

  // 200 g × 300 kcal per 100 g = 600 kcal, ÷ 4 servings = 150 per serving.
  expect(db.savedRecipe).toMatchObject({
    kcal_per_serving: 150,
    protein_g_per_serving: 3,
    carbs_g_per_serving: 33,
    fat_g_per_serving: 0.5,
    nutrition_skipped: [],
  });

  // Clicking + from 4 to 5 servings changes the rice to 250 g (Isabella's
  // servings math), but the saved number is per serving, so it stays 150.
  expect(scaleAmount(200, 4, 5)).toBe(250);
  expect(db.savedRecipe?.kcal_per_serving).toBe(150);
});

// The rules from Isabella's review of PR #60, without a browser.
test("Frying oil counts only what is soaked up, and 'nothing counted' is not 0 kcal", () => {
  const oil = {
    kcal_per_100g: 884,
    protein_g_per_100g: 0,
    carbs_g_per_100g: 0,
    fat_g_per_100g: 100,
    grams_per_cup: 218,
    grams_per_piece: null,
  };
  // 2 tbsp of oil for cooking counts in full: 27 g → 241 kcal ÷ 4 = 60.
  expect(calculateRecipeNutrition([{ name: "olive oil", quantity: 2, unit: "tbsp", nutrition: oil }], 4).kcal_per_serving).toBe(60);
  // 1 liter of oil for deep-frying counts only 15%: 921 g → 138 g → 1,221 kcal ÷ 4 = 305.
  expect(calculateRecipeNutrition([{ name: "vegetable oil", quantity: 1000, unit: "ml", nutrition: oil }], 4).kcal_per_serving).toBe(305);

  // Only salt with no amount: no numbers at all, and salt is listed.
  expect(calculateRecipeNutrition([{ name: "salt", quantity: null, unit: null, nutrition: null }], 2)).toEqual({
    kcal_per_serving: null,
    protein_g_per_serving: null,
    carbs_g_per_serving: null,
    fat_g_per_serving: null,
    nutrition_skipped: ["salt"],
  });
});

// The same story on the real page, with the real database. It uses the shared
// "white rice" from the recipe library, whose USDA answer is already saved
// (migration 007 and scripts/nutrition/load.mts must have run), so no USDA key
// is needed. Not plain "rice": the library has no shared "rice", so the app
// would make a new custom ingredient and ask USDA, which fails without the key
// (as on GitHub).
test("On the recipe page, + changes the rice to 250 g and the kcal per serving stays the same", async ({ page }) => {
  const title = `Nutrition test ${Date.now()}`;
  await signUp(page, newEmail("nutrition"));

  await page.goto("/recipes/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Servings").fill("4");
  await page.getByLabel("Ingredient 1 amount").fill("200");
  await page.getByLabel("Ingredient 1 unit").fill("g");
  await page.getByLabel("Ingredient 1 name").fill("white rice");
  await page.getByLabel("Instructions").fill("1. Cook the rice.");
  await page.locator("main").getByRole("button", { name: "Save recipe" }).click();
  await expect(page).toHaveURL(/\/recipes\/\d+$/);
  const recipeUrl = page.url();

  try {
    const nutrition = page.getByRole("region", { name: "Nutrition per serving" });
    const calories = nutrition.locator("dt", { hasText: "Calories" }).locator("xpath=following-sibling::dd");
    await expect(calories).toHaveText(/^\d+ kcal$/);
    const before = await calories.textContent();
    const list = page.getByRole("list", { name: "Ingredients" });
    await expect(list.getByRole("listitem")).toHaveText(["200 g white rice"]);

    // When I click + to get 5 servings…
    await page.getByRole("button", { name: "More servings" }).click();

    // …the rice is adjusted, and the kcal per serving doesn't change.
    await expect(list.getByRole("listitem")).toHaveText(["250 g white rice"]);
    await expect(calories).toHaveText(before!);
  } finally {
    // Clean up the test recipe. A failed clean-up is only logged.
    try {
      await page.goto(recipeUrl);
      await page.getByRole("button", { name: "Delete" }).click();
      await page.getByRole("button", { name: "Yes, delete" }).click();
      await expect(page).toHaveURL(/\/recipes$/);
    } catch (error) {
      console.warn("Clean-up failed:", error);
    }
  }
});
