"use client";

import { useState } from "react";
import type { RecipeIngredient } from "@/lib/recipes";
import { formatAdjusted, formatQuantity, scaleAmount, servingsLabel } from "@/lib/servings";
import { ServingsStepper } from "../../servings-stepper";

// The recipe page's ingredients with the servings adjuster. The choice is
// only for this visit: nothing is saved and the recipe never changes.
export function AdjustableIngredients({
  ingredients,
  baseServings,
  initialServings,
}: {
  ingredients: RecipeIngredient[];
  baseServings: number;
  // The recipe's own servings, or the servings saved in a meal prep plan.
  initialServings: number;
}) {
  const [servings, setServings] = useState(initialServings);
  const original = servings === baseServings;

  return (
    <section>
      <h2 className="mb-2 font-serif text-xl">Ingredients</h2>
      <div className="mb-4">
        <ServingsStepper servings={servings} onChange={setServings} />
        {!original && (
          <p className="mt-1 text-xs text-muted">Adjusted from the original {servingsLabel(baseServings)}.</p>
        )}
      </div>
      <ul className="flex flex-col gap-1.5" aria-label="Ingredients">
        {ingredients.map((ingredient) => (
          <li key={ingredient.name}>
            {ingredient.quantity !== null && (
              <span className="font-medium">
                {original
                  ? formatQuantity(ingredient.quantity)
                  : formatAdjusted(scaleAmount(ingredient.quantity, baseServings, servings))}{" "}
              </span>
            )}
            {ingredient.unit && <span className="font-medium">{ingredient.unit} </span>}
            {ingredient.name}
          </li>
        ))}
      </ul>
    </section>
  );
}
