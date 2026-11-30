"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { validatePlanRequest } from "@/lib/meal-plan-generator";
import { createMealPlan, deleteMealPlan, setPlanServings } from "@/lib/meal-plans";

export type PlanFormValues = { servings: string; days: string; minutes: string; budget: string };
export type PlanFormState = { error?: string; values?: PlanFormValues };

export async function createPlanAction(_prev: PlanFormState, formData: FormData): Promise<PlanFormState> {
  const values: PlanFormValues = {
    servings: String(formData.get("servings") ?? ""),
    days: String(formData.get("days") ?? ""),
    minutes: String(formData.get("minutes") ?? ""),
    budget: String(formData.get("budget") ?? ""),
  };
  const result = validatePlanRequest(values);
  if (!result.ok) return { error: result.error, values };

  // A new seed each time, so "Make another plan" picks different recipes.
  const seed = Math.floor(Math.random() * 2 ** 31);
  let created: Awaited<ReturnType<typeof createMealPlan>>;
  try {
    // "Make another plan" sends the recipes of the plan on screen to avoid.
    const avoid = String(formData.get("avoid") ?? "")
      .split(",")
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0);
    created = await createMealPlan(result.value, seed, avoid);
  } catch (error) {
    console.error("Creating meal plan failed:", error);
    return { error: "Something went wrong while making your plan. Please try again.", values };
  }
  if ("error" in created) return { error: created.error, values };

  // The dashboard counts meal plans.
  revalidatePath("/", "layout");
  redirect(`/meal-prep/${created.id}`);
}

// The − and + buttons on the plan page (servings adjuster). Saves the
// servings for that recipe, then re-renders the plan so the shopping list
// matches. Returns an error message, or nothing when it worked.
export async function setPlanServingsAction(
  planId: number,
  recipeId: number,
  servings: number,
): Promise<{ error?: string }> {
  try {
    const saved = await setPlanServings(planId, recipeId, servings);
    if (!saved) return { error: "We couldn't save the servings for this recipe." };
  } catch (error) {
    console.error("Saving plan servings failed:", error);
    return { error: "We couldn't save the servings. Please try again." };
  }
  revalidatePath(`/meal-prep/${planId}`);
  return {};
}

export async function deletePlanAction(planId: number) {
  await deleteMealPlan(planId);
  revalidatePath("/", "layout");
  redirect("/meal-prep");
}
