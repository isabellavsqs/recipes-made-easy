"use client";

import { useState, useTransition } from "react";
import { formatAdjusted } from "@/lib/servings";
import { ServingsStepper } from "../../servings-stepper";
import { setPlanServingsAction } from "../actions";

// The servings adjuster for one recipe in a meal prep plan. Each click is
// saved with the plan, and the page (with its shopping list) is updated.
export function PlanServings({
  planId,
  recipeId,
  title,
  initialServings,
  portions,
  baseServings,
}: {
  planId: number;
  recipeId: number;
  title: string;
  initialServings: number;
  // Portions the plan needs: fewer servings than this shows a warning.
  portions: number;
  baseServings: number;
}) {
  const [servings, setServings] = useState(initialServings);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  function change(next: number) {
    setServings(next);
    setError(null);
    startSaving(async () => {
      const result = await setPlanServingsAction(planId, recipeId, next);
      if (result.error) setError(result.error);
    });
  }

  const times = servings / baseServings;
  return (
    <div className="flex flex-col gap-1" aria-busy={saving}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-sm text-muted">Make</span>
        <ServingsStepper servings={servings} onChange={change} label={`Servings of ${title}`} />
        <span className="text-sm text-muted">
          ({times === 1 ? "the recipe as written" : `${formatAdjusted(times)} times the recipe`})
        </span>
      </div>
      {servings < portions && (
        <p role="status" className="rounded-lg bg-accent/10 px-3 py-2 text-sm text-accent">
          That&apos;s fewer than the {formatAdjusted(portions)} {portions === 1 ? "portion" : "portions"} this plan
          needs. You can keep it if you like.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
    </div>
  );
}
