import { getCurrentUser } from "@/lib/auth";
import { isPhrase, PHRASES, spokenStep, splitSteps } from "@/lib/hands-free-core";
import { getRecipe } from "@/lib/recipes";
import { annotateInstructions } from "@/lib/servings";
import { getOrCreateAudio, supabaseAudioStore } from "@/lib/tts";

// GET /api/step-audio?recipe=12&step=0 → the MP3 of step 1 of recipe 12.
// GET /api/step-audio?say=last         → "This is the last step."
// Errors come back as { error: "..." }; hands-free mode then uses the
// browser's own voice instead.
//
// The text is always taken from the saved recipe on the server, never from
// the browser, and getRecipe() goes through Row Level Security, so users can
// only hear recipes they are allowed to read.
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Please log in to use hands-free mode." }, { status: 401 });

  const params = new URL(request.url).searchParams;
  let text: string;

  const say = params.get("say");
  if (say !== null) {
    if (!isPhrase(say)) return Response.json({ error: "Unknown phrase." }, { status: 400 });
    text = PHRASES[say];
  } else {
    const recipeId = Number(params.get("recipe"));
    const step = Number(params.get("step"));
    if (!Number.isInteger(recipeId) || !Number.isInteger(step) || step < 0) {
      return Response.json({ error: "Unknown step." }, { status: 400 });
    }
    const recipe = await getRecipe(recipeId);
    // The same text as the recipe page, with "(4 servings)" after sentences
    // with an ingredient amount (servings adjuster, feature 5).
    const steps = recipe
      ? splitSteps(
          annotateInstructions(
            recipe.instructions,
            recipe.base_servings,
            recipe.ingredients.map((i) => i.name),
          ),
        )
      : [];
    if (step >= steps.length) return Response.json({ error: "Unknown step." }, { status: 404 });
    text = spokenStep(steps, step);
  }

  const result = await getOrCreateAudio(text, supabaseAudioStore());
  if (!result.ok) {
    const messages = {
      not_configured: "Reading aloud isn't set up right now.",
      limit: "Reading aloud has reached its limit for now.",
      failed: "We couldn't load the audio for this step.",
    };
    return Response.json({ error: messages[result.reason] }, { status: result.reason === "limit" ? 429 : 503 });
  }

  return new Response(result.audio, {
    headers: {
      "Content-Type": "audio/mpeg",
      // The same step always gives the same audio until the recipe changes,
      // so the browser may keep it briefly. "private": some recipes are.
      "Cache-Control": "private, max-age=3600",
      "X-Audio-Cache": result.cached ? "hit" : "miss",
    },
  });
}
