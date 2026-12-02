# REFLECTION.md: Recipes Made Easy, team version

**Team:** Isabella Vasques (lead), Bhavya, Austin Schmid, Karim Osman

Isabella's reflection on her solo app is in [written-reflection.md](written-reflection.md). This file is the team reflection from the assignment brief. Each member writes their own section of part 1. Part 2 is written together.

## 1. Experience building on an API

Each member, under their own name (200–300 words): the moment your API or your agent surprised you, with the prompt and the agent's response quoted from your prompt log, and a link to the PR or commit where you caught and fixed it.

### Isabella: TheMealDB (300 new recipes)

My feature added 300 shared recipes from TheMealDB. The plan expected the agent to estimate only what TheMealDB lacked (servings, times, costs). My biggest surprise was that the ingredient lists were sometimes wrong or incomplete.

The clearest case was the recipe "Slow-cooked, Wadadli-spiced Cubano pork belly": its list of ingredients had no pork belly, so the agent's first import tagged it vegan. The good thing was that the agent found this issue in a small portion of the database (10 out of 300). However, allergens and diet tags are calculated from the list, so a missing ingredient means a missing allergen, which could become a safety problem.

The agent caught it while rewording the steps: *"A 'slow-cooked pork belly' listed no pork belly, so it was tagged vegan. Other recipes used eggs, mayonnaise, flour or tahini in the steps without listing them, so their allergens were missing."* ([prompt log](prompts/themealdb.md)) It added the missing ingredients to the 10 recipes (the pork belly fix is in [`batch-10.json`](https://github.com/isabellavsqs/recipes-made-easy/blob/main/scripts/themealdb/estimates/batch-10.json#L166-L170)), then checked every recipe's steps against its allergens. Uncertain recipes were tagged on the safe side and flagged for me. My answer: *"I approve the allergen tags for the 26 recipes flagged. You were very conservative, which is very good. About the spot-check recipes: add eggs as allergen in the Beef stroganoff."* Even after the agent's check, my spot-check found one it had missed ([PR #57](https://github.com/isabellavsqs/recipes-made-easy/pull/57), commit [`7b5d688`](https://github.com/isabellavsqs/recipes-made-easy/commit/7b5d688)).

My lessons: I should have evaluated TheMealDB's data more thoroughly before choosing it. I checked that it had enough recipes and that its terms let us store and change them, but not how clean the data was. Comparing a few more recipe APIs and reading what other developers said about their data quality might have led me to a different source that still met those requirements.

### Bhavya: USDA FoodData Central (nutrition facts)

My feature shows calories, protein, carbs and fat per serving on every recipe. USDA's API looked simple: send an ingredient name, get its nutrition per 100 g. The surprise was that the data wasn't what I expected from a government database.

The first test search for "rice" returned *Rice crackers*. I told the agent: *"just choose rice. Whatever the recipie says should be correct or else we cna look for synonms and we shoudl also use the llm logic in choosing imo."* It built matching rules and a list of hand-picked matches, then ran all 502 ingredients. When it reviewed the results, it found about 60 wrong matches: *"sardines → Fish oil, sardine"* (about four times the calories of real sardines), *"milk → buttermilk"*, *"fries → McDONALD'S"*. It fixed them with a synonyms list ([prompt log](prompts/nutrition.md), commit [`1f39951`](https://github.com/isabellavsqs/recipes-made-easy/commit/1f39951)). USDA also surprised us with limits: the first full run crashed after five minutes on a 503 and lost everything, so the script now saves every 20 ingredients.

The second surprise came from a person, not the API. After #60 was merged, Isabella opened the recipes and noticed croquetas at 1,559 kcal per serving: the 1,000 ml of frying oil was counted as eaten. When I asked the agent to fix it, it recalculated every recipe and found a bigger bug: "4 chicken thighs" or "2 potatoes" weren't counted at all, because they have no unit. Both were fixed in [PR #75](https://github.com/isabellavsqs/recipes-made-easy/pull/75).

What I learned: an API answering doesn't mean the answer is right. The numbers only became trustworthy when someone asked "does this make sense?"

### Austin: Gemini API (fridge photo recognition)

Building on an API was first of all very rewarding, it added an impressive capability, without coding it from scratch, and highlighted how coders can properly reuse someone else's code/product to build faster and better.

For me, the only real surprise came after my photo to food list feature was merged. Because my model didn't have the team's Supabase values accessible on a local environment file, I couldn't run the full browser test. I asked my agent: *"Can you make and run a test that also fakes supabase values or is that not practical?"* It answered that *"Faking Supabase isn't practical"* but tried testing the Gemini code with fake answers instead. Tests were clean, *"All 9 passed"* ([prompt log](prompts/fridge-photo.md)). [PR #55](https://github.com/isabellavsqs/recipes-made-easy/pull/55), PR was clean, and with a note saying the browser test hadn't run yet, we went ahead with the merge.

While testing a part of the app, Isabella found that the browser test failed. She sent me the error report from her agent and I passed it along to my agent to evaluate the issues, which resulted in it confirming two bugs in the actual test itself (which we simulated originally) and not the feature. The test expected a label to read "onion", but *"each chip reads "onion✕" because of its remove button"*. It also *"read the address too early"*, before the new search had loaded. We fixed it in [PR #72](https://github.com/isabellavsqs/recipes-made-easy/pull/72) (commit [`bde0b58`](https://github.com/isabellavsqs/recipes-made-easy/commit/bde0b58)) and ran both versions against the live site, with the old one failing and the new one passing.

Another surprise was how quickly my AI (and myself if was a trained coder to do it manually) was able to fix it! This experience highlighted that all the passed tests in the world can mean nothing if you don't run the actual test that matters. Next time, I'd get the Supabase values before building and run every test locally before merging. A secure shared space to manage those keys and values would also have been valuable.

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
