# Database schema

The database is PostgreSQL on Supabase. Table definitions live in [`supabase/migrations/`](supabase/migrations/).
Every table has **Row Level Security** turned on, so the database itself checks that each user can only read and change their own rows.

## Tables at a glance

| Group | Tables |
|---|---|
| Accounts | `users`, `profiles` |
| My preferences | `user_goals`, `user_allergies`, `user_dislikes`, `user_appliances` |
| Lookup lists | `goals`, `allergies`, `appliances` |
| Recipes | `recipes`, `ingredients`, `ingredient_nutrition`, `recipe_ingredients`, `recipe_allergen_tags`, `recipe_appliances` |
| Hands-free mode | `step_audio` |
| Fridge photos | `fridge_scans` |
| Stars (junction table) | `stars` |
| Meal plans | `meal_plans`, `meal_plan_items` |

## Diagram

```mermaid
erDiagram
    users ||--|| profiles : has
    users ||--o{ user_goals : selects
    goals ||--o{ user_goals : in
    users ||--o{ user_allergies : has
    allergies ||--o{ user_allergies : in
    users ||--o{ user_dislikes : dislikes
    ingredients ||--o{ user_dislikes : in
    users ||--o{ user_appliances : owns
    appliances ||--o{ user_appliances : in
    users ||--o{ recipes : creates
    users ||--o{ ingredients : "adds custom"
    recipes ||--o{ recipe_ingredients : needs
    ingredients ||--o{ recipe_ingredients : in
    recipes ||--o{ recipe_allergen_tags : tagged
    allergies ||--o{ recipe_allergen_tags : in
    recipes ||--o{ recipe_appliances : requires
    appliances ||--o{ recipe_appliances : in
    users ||--o| fridge_scans : "last scan"
    users ||--o{ stars : stars
    recipes ||--o{ stars : starred_in
    users ||--o{ meal_plans : creates
    meal_plans ||--o{ meal_plan_items : contains
    recipes ||--o{ meal_plan_items : used_in
```

## Tables

**PK** = primary key, **FK** = foreign key (points to a row in another table).

### users
One row per account, created automatically on sign up. Passwords are **not** stored here: Supabase Auth keeps them, hashed, in its own `auth.users` table.

| Column | Type | Notes |
|---|---|---|
| id | uuid | PK, same id as the Supabase Auth account |
| email | text | unique |
| created_at | date/time | |

### profiles (one-to-one with users)
Created empty on sign up, then filled in by the onboarding questionnaire.

| Column | Type | Notes |
|---|---|---|
| id | number | PK |
| user_id | uuid | FK → users, unique (one profile per user) |
| diet_type | text | `none`, `vegetarian`, `vegan`, `pescatarian` |
| budget_bracket | text | `$`, `$$`, `$$$` |
| onboarding_completed | true/false | |
| start_preference | text | `meal prep` or `single recipe` |

### Lookup lists: goals, allergies, appliances
Same list for everyone, read-only. Each has `id` (number, PK) and `name` (text, unique).

- **goals:** Save money, Save time, Eat healthier, Improve cooking skills ("Eat more protein" was removed in `005`)
- **allergies:** the 9 major US allergens (Milk, Eggs, Fish, Shellfish, Tree nuts, Peanuts, Wheat, Soy, Sesame)
- **appliances:** Stove, Oven, Microwave, Air fryer

### user_goals, user_allergies, user_appliances, user_dislikes (many-to-many)
Each row says "this user has this goal / allergy / appliance / dislike". The PK is the pair of FKs, so the same pair can't be saved twice.

| Table | Columns |
|---|---|
| user_goals | user_id (FK → users), goal_id (FK → goals). **Maximum 3 per user**, enforced by the database |
| user_allergies | user_id (FK → users), allergy_id (FK → allergies) |
| user_appliances | user_id (FK → users), appliance_id (FK → appliances) |
| user_dislikes | user_id (FK → users), ingredient_id (FK → ingredients) |

### ingredients

| Column | Type | Notes |
|---|---|---|
| id | number | PK |
| name | text | unique (case-insensitive) among shared ingredients |
| category | text | e.g. vegetable, meat, dairy |
| is_staple | true/false | spices, olive oil, butter: ignored when comparing with the fridge |
| is_custom | true/false | added by a user |
| created_by_user_id | uuid | FK → users, empty for shared ingredients |

### recipes

| Column | Type | Notes |
|---|---|---|
| id | number | PK |
| title | text | required |
| cuisine | text | |
| instructions | text | required |
| prep_minutes, cook_minutes | number | |
| base_servings | number | required, more than 0 |
| cost_bracket | text | `$`, `$$`, `$$$` |
| diet_tags | list of text | e.g. `{vegan, vegetarian}` |
| source_type | text | `seed` (shared library), `user`, `instagram` |
| source_url | text | where a seed recipe came from |
| image_url, image_credit | text | Photo and its credit: Unsplash for the first 30 library recipes, TheMealDB for the imported ones |
| themealdb_id | text | Unique. The TheMealDB recipe it was imported from (added in `006`, TEAM-PLAN.md feature 1). Empty for all other recipes, and stops the same recipe from being imported twice |
| kcal_per_serving, protein_g_per_serving, carbs_g_per_serving, fat_g_per_serving | number | Nutrition per serving from USDA (added in `007`, TEAM-PLAN.md feature 2). Empty until calculated, or if USDA couldn't be reached |
| nutrition_skipped | list of text | Ingredients that couldn't be counted (no USDA match, no amount, or a unit like "handful"). Empty if all were counted (`007`) |
| created_by_user_id | uuid | FK → users. Empty only for seed recipes |
| created_at | date/time | used for "newest first" |

### ingredient_nutrition (one-to-one with ingredients, added in `007`)
What USDA FoodData Central told us about each ingredient, so we never ask twice (TEAM-PLAN.md feature 2). A row with an empty `fdc_id` means "looked up, no match".

| Column | Type | Notes |
|---|---|---|
| ingredient_id | number | PK, FK → ingredients |
| fdc_id | number | The matched USDA food. Empty if there is no match |
| fdc_description | text | The USDA food's name, so we can check the match |
| kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g | number | Empty if there is no match |
| grams_per_cup | number | Turns cups, tablespoons and teaspoons into grams |
| grams_per_piece | number | Turns amounts like "1 onion" into grams |
| fetched_at | date/time | When we asked USDA |

### recipe_ingredients, recipe_allergen_tags, recipe_appliances (many-to-many)

| Table | Columns |
|---|---|
| recipe_ingredients | recipe_id (FK → recipes), ingredient_id (FK → ingredients), quantity (number), unit (text), position (number: the order the ingredient is listed in, added in `004`) |
| recipe_allergen_tags | recipe_id (FK → recipes), allergy_id (FK → allergies) |
| recipe_appliances | recipe_id (FK → recipes), appliance_id (FK → appliances) |

### stars (junction table between users and recipes)
**One table for everyone.** Each row means "this user starred this recipe".

| Column | Type | Notes |
|---|---|---|
| id | number | PK |
| user_id | uuid | FK → users |
| recipe_id | number | FK → recipes |
| starred_at | date/time | |

The pair (user_id, recipe_id) is unique, so a user can't star the same recipe twice. A user can only star recipes they are allowed to see.

### meal_plans (one-to-many from users) and meal_plan_items (one-to-many from meal_plans)

| Table | Columns |
|---|---|
| meal_plans | id (PK), user_id (FK → users), servings_per_meal (number), days (number, 1–7), time_available_minutes (number), budget_bracket (text), created_at (date/time) |
| meal_plan_items | id (PK), meal_plan_id (FK → meal_plans), recipe_id (FK → recipes), day_number (number, 1–7), servings_to_make (number, 1–100) |

`servings_to_make` (servings adjuster, migration `008`): the servings the user chose for this recipe in this plan with the − and + buttons, the same on every day it covers. Empty means the plan's own calculation. The shopping list is scaled to it.

### step_audio (hands-free mode, migration `009`)
The saved OpenAI audio for each step that has been read aloud, so the same text is only paid for once, whoever opens it. The MP3 files are in the private Supabase Storage bucket `step-audio`.

| Column | Type | Notes |
|---|---|---|
| text_hash | text | PK. Fingerprint (SHA-256) of the model, voice and exact text read. An edited step or a new voice gets a new row |
| storage_path | text | The MP3 file in the `step-audio` bucket |
| model | text | e.g. `tts-1` |
| voice | text | e.g. `alloy` |
| char_count | number | Characters sent to OpenAI (what we paid for) |
| bytes | number | Size of the MP3 |
| created_at | date/time | |

### fridge_scans (one-to-one with users, migration `010`)
The foods from each user's latest photo scan on Single Dish (TEAM-PLAN.md feature 3), so they can use the list again without another Gemini request. A new scan replaces the old one. The photos are never saved.

| Column | Type | Notes |
|---|---|---|
| user_id | uuid | PK, FK → users (one row per user) |
| foods | list of text | 1 to 30 food names |
| scanned_at | date/time | |

## Who can see what (Row Level Security)

| Data | Rule |
|---|---|
| Seed recipes (shared library) | Every logged-in user can read them. Nobody can edit them from the app |
| My own recipes | Only I can read, edit or delete them |
| Ingredient nutrition | Readable for every ingredient I can see. I can only add or change it for my own custom ingredients (shared ones are filled in by `scripts/nutrition/load.mts`) |
| Profile, goals, allergies, dislikes, appliances, stars, meal plans, last fridge scan | Only the user they belong to |
| Lookup lists | Every logged-in user can read them |
| Step audio (`step_audio` and the `step-audio` bucket) | No user can read or write it directly. Only our server, with the Supabase secret key, saves and loads it. Users hear it through `/api/step-audio`, which first checks they can read the recipe |
| Logged-out visitors | See nothing |

## Plan vs. what was built

Compared with PLAN.md §3, the agent built the tables as designed, with these differences:

| Plan | Built | Why |
|---|---|---|
| `users.password_hash` | No password column | Supabase Auth stores hashed passwords in `auth.users` |
| "Primary keys are `id` in every table" | Many-to-many tables use the pair of FKs as PK | Stops the same pair from being saved twice, and no extra id is needed |
| `recipes.diet_tags`: text | List of text | A recipe can be both vegan and vegetarian |
| No date on recipes | `recipes.created_at` | Needed for the "newest first" sort |
| No photo columns | `recipes.image_url`, `image_credit` | Unsplash photos (reality log #7) |
| Max 3 goals (only in the features) | Enforced by the database | The rule holds even if the app has a bug |
| `recipe_ingredients`: recipe, ingredient, quantity, unit | Also `position` (migration `004`) | Ingredients show in the order the recipe lists them, not alphabetically |
| Goals given only as examples | 4 fixed goals in the `goals` table | The questionnaire needs a fixed list ("Eat more protein" removed in `005`) |
| Fridge contents "not stored" (design note) | Not stored, except the foods from the last photo scan (`fridge_scans`, migration `010`) | The list being searched only lives in the page address (`/suggest?have=…`). The team brief asks every API feature to save something |

The story behind each change, and who decided, is in [`notes/reality-log.md`](notes/reality-log.md).
