# Prompt log: Feature 2 (team plan), Nutrition facts with USDA FoodData Central

Issue: #61 · PRs: #60 (feature), #75 (fixes after review), this PR (test) · Agent: Claude Code (cloud session, pushing from my Mac)

## Prompts

**Prompt 1**
> If you look at the plan.md document in that recipe, I'm also a collaborator on that repo, and I can add code to it. In the plan.md, there is one of the features that I have to build. Can you look into that, and then we can build it?

**Agent response (summary):** The agent found my feature in TEAM-PLAN.md (feature 2: calories, protein, carbs and fat per serving from USDA), explained it in plain words, and flagged two blockers: my test needs Isabella's + servings button (feature 5), and it couldn't push to the repo from its cloud session.

**Prompt 2**
> I have the API key. I don't have the Supabase values, but can we get started and do the other things?

**Agent response (summary):** It started with what didn't need Supabase: migration `007_nutrition.sql` (5 new columns on `recipes` and the `ingredient_nutrition` table) and `src/lib/nutrition-math.ts` (amounts to grams, add up, divide by servings). It checked the plan's example: 200 g of rice for 4 servings at 300 kcal per 100 g gives 150 kcal per serving.

**Prompt 3** (USDA's search said "rice" was *Rice crackers* and "eggs" was *Egg white*)
> just choose rice. Whatever the recipie says should be correct or else we cna look for synonms and we shoudl also use the llm logic in choosing imo

**Agent response (summary):** It built the matching in three levels: a hand-picked list (`src/lib/usda-overrides.ts`, e.g. "rice" → plain white rice), then rules (the recipe's name must match the start of USDA's name, raw foods win, brands, snacks and "reduced fat" versions lose), then a second search with "raw". For the "LLM logic", the agent reviewed the matches itself once and saved its corrections as synonyms, so the app never pays for an AI call.

**Prompt 4**
> i created the draft pr, now run all 502

**Agent response (summary):** `scripts/nutrition/match.mts` looked up all 502 shared ingredients. The first run crashed after 5 minutes on a USDA 503 and lost everything, so the script now retries, saves every 20 ingredients and reads USDA's "requests left" counter (our key's real limit was 3,600 an hour, not the 1,000 in the plan). The agent then reviewed all 299 matches and found about 60 wrong ones, for example "sardines" → *Fish oil, sardine* and "milk" → *buttermilk*. With a synonyms list, 411 of 502 matched.

**Prompt 5**
> Okay

(to: "I do steps 5 to 7 while you do the onboarding PR")

**Agent response (summary):** The recipe page got a "Nutrition per serving" box with the USDA credit and "Information not found for: …". Saving a recipe recalculates it, and new custom ingredients are looked up once. If USDA is down, the recipe still saves and says "not available yet". `scripts/nutrition/load.mts` fills the database for all recipes with the same code as the website. Isabella ran migration 007 and the script: all 337 recipes got numbers.

**Prompt 6** (after Isabella's review of #60: deep-frying oil counted as eaten, "0 kcal" recipes, missing foods)
> Okay do it. No way to unmerge now right?

**Agent response (summary):** It recalculated all 330 shared recipes locally and reproduced Isabella's findings, then found a bigger bug: amounts with no unit ("4 chicken thighs", "2 potatoes") were skipped. Fixes in #75: a cup or more of oil counts only 15% (croquetas 1,559 → about 600 kcal), "nothing counted" shows "Nutrition is not available" instead of 0 kcal, USDA item portions (thigh, slice…) give piece weights, and masarepa, manchego, serrano ham and broad beans got matches (415 of 502). Karim approved it.

**Prompt 7**
> It took 5-6 hours for sure. changed a bit yes

**Agent response (summary):** This PR: the plan's test (`tests/nutrition.spec.ts`), this prompt log, my reflection section and my Plan vs. Reality row. The first test fakes USDA's answer (rice 300 kcal per 100 g) and the database, and checks that 150 kcal per serving is saved and stays 150 when + changes the rice to 250 g. Red then green: with the "÷ servings" step removed, it failed with 600 instead of 150; restored, it passed.

## Problems and decisions along the way

- **Pushing from the cloud:** the agent's cloud session had no GitHub access to Isabella's repo, so I first pushed patch files myself, then connected my Mac so the agent could push with my login.
- **A merge without approval:** #60 was merged by a teammate before anyone approved it, and later I merged Isabella's #67 myself. Both broke the "author merges after an approval" rule. #75 and this PR waited for an approval.
- **Known limit:** "16 potatoes" are counted as medium potatoes, even if a recipe means small new potatoes.
