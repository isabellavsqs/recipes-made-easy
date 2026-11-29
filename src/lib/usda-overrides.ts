// Ingredients whose USDA match we chose by hand (TEAM-PLAN.md feature 2).
// The rules in usda-core.ts find most matches on their own. These are the
// ones where USDA's search picks the wrong food (a deli product, a
// reduced-sodium version...) or finds nothing because the recipe's name is
// different from USDA's. Checked before any search, so they also save requests.
//
// To add one: search https://fdc.nal.usda.gov (filter "SR Legacy"), copy the
// food's FDC id and name, and add a line. Keys are lowercase ingredient names.

export const USDA_OVERRIDES: Record<string, { fdcId: number; usda: string }> = {
  rice: { fdcId: 169756, usda: "Rice, white, long-grain, regular, raw, unenriched" },
  "white rice": { fdcId: 169756, usda: "Rice, white, long-grain, regular, raw, unenriched" },
  "basmati rice": { fdcId: 169756, usda: "Rice, white, long-grain, regular, raw, unenriched" },
  "jasmine rice": { fdcId: 169756, usda: "Rice, white, long-grain, regular, raw, unenriched" },
  "chicken breast": { fdcId: 171077, usda: "Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw" },
  "soy sauce": { fdcId: 174277, usda: "Soy sauce made from soy and wheat (shoyu)" },
  "canned diced tomatoes": { fdcId: 170051, usda: "Tomatoes, red, ripe, canned, packed in tomato juice" },
};

export function findOverride(ingredient: string) {
  return USDA_OVERRIDES[ingredient.trim().toLowerCase()] ?? null;
}
