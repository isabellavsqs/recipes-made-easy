-- 008: servings adjuster (TEAM-PLAN.md §3 and §4, feature 5).
-- The servings a user chose for a recipe in one of their meal prep plans,
-- with the − and + buttons on the plan page. It is the same on every day
-- the recipe covers, so it is saved on each of that recipe's rows.
-- Empty means the plan's own calculation (what the plan says to make).
-- Only adds a column, so the live site keeps working. Safe to run more than
-- once. Users can already change only their own plans' rows (RLS policy
-- "Own meal plan items" in 002), so no new policy is needed.

alter table public.meal_plan_items
  add column if not exists servings_to_make numeric
  check (servings_to_make between 1 and 100);
