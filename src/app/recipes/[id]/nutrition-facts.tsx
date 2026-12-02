// Calories, protein, carbs and fat per serving (TEAM-PLAN.md feature 2).
// The numbers are per serving, so they stay the same when the servings
// change. They come from USDA FoodData Central, which asks to be credited.

import type { Recipe } from "@/lib/recipes";

type Props = Pick<
  Recipe,
  "kcal_per_serving" | "protein_g_per_serving" | "carbs_g_per_serving" | "fat_g_per_serving" | "nutrition_skipped"
>;

const grams = (value: number | null) => `${Number(value ?? 0).toLocaleString("en-US", { maximumFractionDigits: 1 })} g`;

export function NutritionFacts(props: Props) {
  if (props.kcal_per_serving === null) {
    return (
      <section aria-labelledby="nutrition" className="mb-8 rounded-xl border border-line p-4 text-sm">
        <h2 id="nutrition" className="mb-1 font-serif text-lg">
          Nutrition per serving
        </h2>
        {props.nutrition_skipped.length > 0 ? (
          // Calculated, but none of the foods could be counted.
          <p className="text-muted">
            Nutrition is not available. Information not found for: {props.nutrition_skipped.join(", ")}
          </p>
        ) : (
          // Not calculated yet (or USDA couldn't be reached when saving).
          <p className="text-muted">Nutrition is not available yet.</p>
        )}
      </section>
    );
  }

  const facts = [
    { label: "Calories", value: `${Math.round(Number(props.kcal_per_serving))} kcal` },
    { label: "Protein", value: grams(props.protein_g_per_serving) },
    { label: "Carbs", value: grams(props.carbs_g_per_serving) },
    { label: "Fat", value: grams(props.fat_g_per_serving) },
  ];

  return (
    <section aria-labelledby="nutrition" className="mb-8 rounded-xl border border-line p-4">
      <h2 id="nutrition" className="mb-3 font-serif text-lg">
        Nutrition per serving
      </h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt className="text-sm text-muted">{fact.label}</dt>
            <dd className="text-lg font-medium">{fact.value}</dd>
          </div>
        ))}
      </dl>
      {props.nutrition_skipped.length > 0 && (
        <p className="mt-3 text-sm text-muted">Information not found for: {props.nutrition_skipped.join(", ")}</p>
      )}
      <p className="mt-2 text-xs text-muted">
        Nutrition data from{" "}
        <a href="https://fdc.nal.usda.gov" className="underline" target="_blank" rel="noreferrer">
          USDA FoodData Central
        </a>
        .
      </p>
    </section>
  );
}
