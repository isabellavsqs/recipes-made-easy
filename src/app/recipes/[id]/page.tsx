import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getRecipe } from "@/lib/recipes";
import { isStarred } from "@/lib/stars";
import { deleteRecipeAction, setStarAction } from "../actions";
import { totalTime } from "@/lib/recipe-search";
import { COST_NOTE, costLabel } from "@/lib/recipe-validation";
import { formatQuantity } from "../recipe-card";
import { RecipeImage } from "../recipe-image";
import { StarButton } from "../star-button";
import { DeleteRecipeButton } from "./delete-recipe-button";
import { HandsFree } from "./hands-free";
import { NutritionFacts } from "./nutrition-facts";
import { splitSteps } from "@/lib/hands-free-core";
import { EstimatesNote } from "../../estimates-note";

export const metadata: Metadata = { title: "Recipe · Recipes Made Easy" };

export default async function RecipePage(props: PageProps<"/recipes/[id]">) {
  const { id } = await props.params;
  const recipe = Number.isInteger(Number(id)) ? await getRecipe(Number(id)) : null;
  if (!recipe) notFound();
  const starred = await isStarred(recipe.id);

  const minutes = totalTime(recipe);
  const facts = [
    recipe.cuisine && { label: "Cuisine", value: recipe.cuisine },
    { label: "Servings", value: String(recipe.base_servings) },
    recipe.prep_minutes !== null && { label: "Prep", value: `${recipe.prep_minutes} min` },
    recipe.cook_minutes !== null && { label: "Cook", value: `${recipe.cook_minutes} min` },
    minutes !== null && { label: "Total", value: `${minutes} min` },
    recipe.cost_bracket && { label: `Cost ${COST_NOTE}`, value: costLabel(recipe.cost_bracket) },
  ].filter((fact): fact is { label: string; value: string } => Boolean(fact));

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
      <Link
        href={recipe.isMine ? "/recipes" : "/browse"}
        className="mb-6 inline-block text-sm font-medium text-muted hover:text-foreground"
      >
        ← {recipe.isMine ? "My Recipes" : "Browse"}
      </Link>

      <article className="overflow-hidden rounded-2xl border border-line bg-white">
        <RecipeImage recipe={recipe} full className="h-56 sm:h-72" />

        <div className="p-6 sm:p-8">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
            <h1 className="font-serif text-3xl leading-tight sm:text-4xl">{recipe.title}</h1>
            <div className="flex gap-2">
              <StarButton
                title={recipe.title}
                starred={starred}
                action={setStarAction.bind(null, recipe.id)}
              />
              {recipe.isMine && (
                <>
                  <Link
                    href={`/recipes/${recipe.id}/edit`}
                    className="rounded-full border border-line px-4 py-1.5 text-sm font-medium transition hover:border-primary"
                  >
                    Edit
                  </Link>
                  <DeleteRecipeButton
                    title={recipe.title}
                    action={deleteRecipeAction.bind(null, recipe.id)}
                  />
                </>
              )}
            </div>
          </div>

          {recipe.diet_tags.length > 0 && (
            <ul className="mb-4 flex flex-wrap gap-2">
              {recipe.diet_tags.map((tag) => (
                <li
                  key={tag}
                  className="rounded-full bg-primary/10 px-3 py-0.5 text-sm capitalize text-primary"
                >
                  {tag}
                </li>
              ))}
            </ul>
          )}

          <dl className="mb-8 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt className="text-muted">{fact.label}</dt>
                <dd className="font-medium">{fact.value}</dd>
              </div>
            ))}
          </dl>

          <NutritionFacts {...recipe} />

          <div className="grid gap-8 sm:grid-cols-[1fr_1.6fr]">
            <section>
              <h2 className="mb-3 font-serif text-xl">Ingredients</h2>
              <ul className="flex flex-col gap-1.5">
                {recipe.ingredients.map((ingredient) => (
                  <li key={ingredient.name}>
                    {ingredient.quantity !== null && (
                      <span className="font-medium">{formatQuantity(ingredient.quantity)} </span>
                    )}
                    {ingredient.unit && <span className="font-medium">{ingredient.unit} </span>}
                    {ingredient.name}
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-serif text-xl">Instructions</h2>
                <HandsFree recipeId={recipe.id} title={recipe.title} steps={splitSteps(recipe.instructions)} />
              </div>
              <p className="whitespace-pre-line leading-relaxed">{recipe.instructions}</p>
            </section>
          </div>

          {(recipe.allergens.length > 0 || recipe.appliances.length > 0) && (
            <div className="mt-8 flex flex-col gap-2 border-t border-line pt-6 text-sm">
              {recipe.allergens.length > 0 && (
                <p>
                  <span className="text-muted">Contains: </span>
                  {recipe.allergens.map((a) => a.name).join(", ")}
                </p>
              )}
              {recipe.appliances.length > 0 && (
                <p>
                  <span className="text-muted">Appliances: </span>
                  {recipe.appliances.map((a) => a.name).join(", ")}
                </p>
              )}
            </div>
          )}

          <EstimatesNote className="mt-6" />

          {(recipe.source_url || recipe.themealdb_id) && (
            <p className="mt-2 text-sm text-muted">
              {recipe.themealdb_id ? (
                <>
                  Recipe from{" "}
                  <a
                    href={`https://www.themealdb.com/meal/${recipe.themealdb_id}`}
                    className="underline"
                    target="_blank"
                    rel="noreferrer"
                  >
                    TheMealDB
                  </a>
                  {recipe.source_url && <>, adapted from </>}
                </>
              ) : (
                <>Adapted from </>
              )}
              {recipe.source_url && (
                <a href={recipe.source_url} className="underline" target="_blank" rel="noreferrer">
                  the original recipe
                </a>
              )}
              {recipe.image_credit && <> · {recipe.image_credit}</>}
            </p>
          )}
        </div>
      </article>
    </main>
  );
}
