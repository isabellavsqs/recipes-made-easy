# REFLECTION.md: Recipes Made Easy, team version

**Team:** Isabella Vasques (lead), Bhavya, Austin Schmid, Karim Osman

Isabella's reflection on her solo app is in [written-reflection.md](written-reflection.md). This file is the team reflection from the assignment brief. Each member writes their own section of part 1. Part 2 is written together.

## 1. Experience building on an API

Each member, under their own name (200–300 words): the moment your API or your agent surprised you, with the prompt and the agent's response quoted from your prompt log, and a link to the PR or commit where you caught and fixed it.

### Isabella: TheMealDB (300 new recipes)

*To be added by Isabella.*

### Bhavya: USDA FoodData Central (nutrition facts)

*To be added by Bhavya.*

### Austin: Gemini API (fridge photo recognition)

*To be added by Austin.*

### Karim: Hands-free mode (OpenAI TTS + Web Speech)

My feature was hands-free cooking. The app reads each step aloud and moves on when you say "next". Our team plan said to use the browser's Web Speech API for both reading and listening, and to store nothing. The first surprise came before any code was written.

My first prompt was: *"i need your help in adding an API for the web speech feature… make sure to follow what is required in the word document."* The agent read the brief and stopped: *"The brief's Team Spine says every API feature must be called from the server (#2) and save something (#3). The plan's Web Speech card does neither: Web Speech only runs in the browser, and the card says 'Store: nothing'."* ([prompt log](prompts/hands-free-mode.md))

A browser API can't be called from a server at all. I asked for the differences in features and costs before deciding. Google Cloud TTS was cheaper if we stayed inside its free tier, but I was worried about going over the limit without noticing and causing problems. So I chose OpenAI's text-to-speech instead, which comes to about $6 once, because each step's audio is saved in Supabase and reused for every user. Reading aloud moved to OpenAI on our server, and Web Speech stayed for voice commands ([PR #59](https://github.com/isabellavsqs/recipes-made-easy/pull/59), recorded in [PR #63](https://github.com/isabellavsqs/recipes-made-easy/pull/63)).

The second surprise I only noticed after the PR was approved, when I reread my prompt log. The agent's first test sent fake "mp3" bytes. The browser refused to play them and quietly switched to its own voice. The test still passed, but it wasn't checking our server audio at all. The agent caught this while checking a screenshot, and fixed it before committing by sending a real silent WAV file and checking that the fallback is *not* used (commit [`dd17dad`](https://github.com/isabellavsqs/recipes-made-easy/commit/dd17dad)). A green test can pass for the wrong reason, and I now read the prompt log before I approve anything.

## 2. Someone else's code

*Written together (300–500 words).*

### The reviews that mattered

**1. The keys for hands-free mode ([Isabella on #59](https://github.com/isabellavsqs/recipes-made-easy/pull/59#issuecomment-7260051529)).** This was a setup review, not a code review: it changed how the keys were set up, not Karim's code. His feature saves each step's audio with the Supabase secret key, which skips every Row Level Security rule, and his PR asked for it on Vercel for Production and every preview. Instead, I created a separate key just for Vercel, marked it Sensitive and allowed it only on his branch's preview, which I removed after the merge. I also asked him to set a spending limit on his OpenAI account ([first comment](https://github.com/isabellavsqs/recipes-made-easy/pull/59#issuecomment-7259098400)). Without this, the key from my own computer would have reached every preview, so code on any unreviewed branch could have used it.

**2. The nutrition numbers ([Isabella on #60](https://github.com/isabellavsqs/recipes-made-easy/pull/60#issuecomment-7290572651)).** Checking Bhavya's feature, Isabella found frying oil counted as eaten (croquetas at 1,559 kcal per serving) and six recipes showing "0 kcal". Bhavya [fixed them](https://github.com/isabellavsqs/recipes-made-easy/pull/60#issuecomment-7297862355) in [#75](https://github.com/isabellavsqs/recipes-made-easy/pull/75), plus a bug that skipped amounts like "4 chicken thighs" ([`nutrition-math.ts`](src/lib/nutrition-math.ts)). Without this comment, wrong nutrition facts would have stayed live.

### The hard part

**Isabella (owner):** The hardest part was being the person everyone depended on to finish their features. I owned Supabase and Vercel, so I ran every migration (006 to 009), created the secret keys, added teammates' API keys to Vercel and ran Bhavya's nutrition script, sometimes pushing back to avoid exposing user data or running up costs. The plan chose this ([TEAM-PLAN §4](TEAM-PLAN.md#4-database-changes)), but it made me a bottleneck: only my computer had every key, so teammates couldn't run the full tests, and Austin's fridge photo test reached `main` failing ([#72](https://github.com/isabellavsqs/recipes-made-easy/pull/72) fixes it). We should have given everyone access from the start, with guardrails: a test database they could change freely, while the live database and its secret keys stay with the owner.

**Bhavya, Austin and Karim (teammates):** The hardest part was fitting features into infrastructure we knew little about, without admin access or every key. Karim wrote [`admin.ts`](src/lib/supabase/admin.ts) and [migration 009](supabase/migrations/009_step_audio.sql) without ever seeing the secret key they needed ([#59](https://github.com/isabellavsqs/recipes-made-easy/pull/59)). Bhavya built with fake data, then waited for Isabella to run [migration 007](supabase/migrations/007_nutrition.sql) and [`load.mts`](scripts/nutrition/load.mts) ([#60](https://github.com/isabellavsqs/recipes-made-easy/pull/60), [#75](https://github.com/isabellavsqs/recipes-made-easy/pull/75)). Austin merged [#55](https://github.com/isabellavsqs/recipes-made-easy/pull/55) without running its browser test, which needed [#72](https://github.com/isabellavsqs/recipes-made-easy/pull/72), and saving scans waited on [migration 010](supabase/migrations/010_fridge_scans.sql) ([#79](https://github.com/isabellavsqs/recipes-made-easy/pull/79)). Coordination mostly happened in WhatsApp, because GitHub notifications aren't where people look first ([Bhavya](https://github.com/isabellavsqs/recipes-made-easy/pull/74#issuecomment-7338532194)). We should have changed the plan once access became a bottleneck. We also learned to treat keys by risk: the free, read-only USDA key could be texted, but the Supabase secret key needs a password manager.
