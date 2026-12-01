"use client";

import { canStep, servingsLabel, stepServings } from "@/lib/servings";

// The − and + buttons of the servings adjuster (TEAM-PLAN.md feature 5).
// Nothing to type: each click goes one serving down or up, from 1 to 100.
export function ServingsStepper({
  servings,
  onChange,
  label = "Servings",
}: {
  servings: number;
  onChange: (servings: number) => void;
  label?: string;
}) {
  const button =
    "flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-lg font-medium transition hover:border-primary disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line";
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button
        type="button"
        className={button}
        aria-label="Fewer servings"
        disabled={!canStep(servings, -1)}
        onClick={() => onChange(stepServings(servings, -1))}
      >
        −
      </button>
      <output aria-live="polite" className="min-w-24 text-center font-medium">
        {servingsLabel(servings)}
      </output>
      <button
        type="button"
        className={button}
        aria-label="More servings"
        disabled={!canStep(servings, 1)}
        onClick={() => onChange(stepServings(servings, 1))}
      >
        +
      </button>
    </div>
  );
}
