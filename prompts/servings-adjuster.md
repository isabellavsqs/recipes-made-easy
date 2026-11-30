# Prompt log: Feature 5 (team plan), servings adjuster

Issue: #66 · Branch: `feature/servings-adjuster` · Agent: Claude Code · Date: Nov 30, 2026

## Prompts

**Prompt 1**
> ok she will work on the quick fixes. now I want to work on feature 5. write me only the issue text, including the "when done" things inside team-plan

**Agent response (summary):** The agent wrote the Issue from TEAM-PLAN.md: the user story, every feature rule from §3, migration 008 from §4, test 5 from §5, and the main path, edge case and "every feature also needs" list from §6 as checkboxes. It also noted that feature 5 must be merged before feature 2's PR, because Bhavya's test uses the + button.

**Prompt 2**
> issue and new branch created (feature/servings-adjuster). can you work on the feature?

**Agent response (summary):** The agent read the recipe page, the meal prep code, the Edit form, hands-free mode and the existing tests, then built the feature:

- **`src/lib/servings.ts`** (no database code, so the page, the plan, hands-free mode and the test share it):
  - The math: original amount ÷ original servings × chosen servings, always from the original.
  - Decimals with at most 2 digits.
  - The − and + steps from 1 to 100 (1.5 → 2 or 1).
  - The rule that adds "(4 servings)" to sentences with an ingredient amount.
- **The rule was tried on all 1,570 real steps first.** Two fixes came out of that: "in" before a number was blocking real amounts ("Soak the saffron in 3 1/2 tbsp of hot water"), and "1 tbsp each of salt and sugar" is an amount, not "per item".
- **Recipe page:** − and + next to the servings, in the Ingredients heading. The steps show "(4 servings)". Opened from a plan (`?plan=`), it starts at the plan's servings and links back to the plan.
- **Hands-free mode:** the server reads the same annotated steps.
- **Meal plan page:** − and + for each recipe. Each click is saved (migration `008`, `meal_plan_items.servings_to_make`) and the shopping list follows it. A warning appears below the portions the plan needs. Shopping list amounts are decimals.
- **Edit form:** the warning "You changed the servings. Check that you also adjusted the ingredient amounts." It doesn't block saving.
- **Tests:** `tests/servings-adjuster.spec.ts` has test 5, the rules without a browser, the Edit form warning, and the meal plan main path (needs 008).
  - **Red, then green:** with the math changed to add servings instead of multiplying, test 5 fails ("201 g rice", "3 eggs" instead of "250 g rice", "2.5 eggs"). With it back, it passes.
  - **Full suite:** 24 tests pass. Only `fridge-photo.spec.ts` (feature 3) fails, the same known test bug as before; this branch doesn't touch it.

Decisions the plan didn't settle are in the reality log (T3).

**Prompt 3**
> I want to run it now

> ran, no issues. yes log the change. now which screenshots do I need to do (step #2)?

**Agent response (summary):** Isabella ran migration 008 before the review, as she did for 006, and the agent added it to reality log T2. With the new column in place, all 4 tests in `servings-adjuster.spec.ts` pass, including the meal plan one. The agent then listed the red and green screenshots to take.

## Still to do

- ~~Isabella: run migration 008, then the meal plan test.~~ Done Nov 30 (prompt 3).
- Red and green screenshots, and a check on a phone-sized screen.
- Open the PR. Bhavya reviews it (TEAM-PLAN §6). It merges before feature 2's PR (#60).
- After merging: check on the live site.
