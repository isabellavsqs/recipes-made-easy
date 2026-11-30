-- 007: nutrition facts per serving (TEAM-PLAN.md §3 and §4, feature 2).
-- Calories, protein, carbs and fat come from USDA FoodData Central
-- (public domain). We look each ingredient up once and store the answer in
-- ingredient_nutrition, then store each recipe's per-serving result on the
-- recipe itself, so USDA is never asked twice for the same ingredient.
-- Only adds things, so the live site keeps working. Safe to run more than once.

begin;

---------------------------------------------------------------------------
-- recipes: the result for each recipe (empty until calculated)
---------------------------------------------------------------------------

alter table public.recipes add column if not exists kcal_per_serving numeric;
alter table public.recipes add column if not exists protein_g_per_serving numeric;
alter table public.recipes add column if not exists carbs_g_per_serving numeric;
alter table public.recipes add column if not exists fat_g_per_serving numeric;
-- Names of the ingredients that could not be counted (no USDA match, no
-- amount, or a unit we cannot turn into grams). Empty if all were counted.
alter table public.recipes add column if not exists nutrition_skipped text[] not null default '{}';

---------------------------------------------------------------------------
-- ingredient_nutrition: what USDA told us about each ingredient
-- (one-to-one with ingredients)
---------------------------------------------------------------------------

create table if not exists public.ingredient_nutrition (
  ingredient_id int primary key references public.ingredients (id) on delete cascade,
  fdc_id bigint,             -- the matched USDA food; empty if there is no match
  fdc_description text,      -- the USDA food's name, so we can check the match
  kcal_per_100g numeric check (kcal_per_100g >= 0),
  protein_g_per_100g numeric check (protein_g_per_100g >= 0),
  carbs_g_per_100g numeric check (carbs_g_per_100g >= 0),
  fat_g_per_100g numeric check (fat_g_per_100g >= 0),
  grams_per_cup numeric check (grams_per_cup > 0),     -- turns cups, tbsp, tsp into grams
  grams_per_piece numeric check (grams_per_piece > 0), -- turns "1 onion" into grams
  fetched_at timestamptz not null default now()
);

alter table public.ingredient_nutrition enable row level security;

-- Read nutrition for any ingredient you are allowed to see.
drop policy if exists "Read nutrition of visible ingredients" on public.ingredient_nutrition;
create policy "Read nutrition of visible ingredients" on public.ingredient_nutrition
  for select to authenticated
  using (exists (select 1 from public.ingredients i
                 where i.id = ingredient_id
                   and (i.created_by_user_id is null or i.created_by_user_id = (select auth.uid()))));

-- Add or refresh nutrition only for your own custom ingredients.
-- (Shared ingredients are filled in by the nutrition script, which uses the
-- Supabase secret key and so is not limited by these rules.)
drop policy if exists "Add nutrition of own ingredients" on public.ingredient_nutrition;
create policy "Add nutrition of own ingredients" on public.ingredient_nutrition
  for insert to authenticated
  with check (exists (select 1 from public.ingredients i
                      where i.id = ingredient_id and i.created_by_user_id = (select auth.uid())));

drop policy if exists "Update nutrition of own ingredients" on public.ingredient_nutrition;
create policy "Update nutrition of own ingredients" on public.ingredient_nutrition
  for update to authenticated
  using (exists (select 1 from public.ingredients i
                 where i.id = ingredient_id and i.created_by_user_id = (select auth.uid())))
  with check (exists (select 1 from public.ingredients i
                      where i.id = ingredient_id and i.created_by_user_id = (select auth.uid())));

commit;
