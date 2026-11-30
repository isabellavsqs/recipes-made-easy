# Prompt log: Feature 4 (team plan), Hands-free mode with OpenAI TTS and Web Speech

Issue: #58 · Branch: `api/hands-free-mode` · Agent: Claude Code

## Prompts

**Prompt 1**
> https://github.com/isabellavsqs/recipes-made-easy/ this is the repo for the group assignment. i need your help in adding an API for the web speech feature. you can find it in the repo's Team-Plan, it is under my name Karim. make sure to follow what is required in the word document. Ask for my input when you are unsure of something i want to be in the loop for the decisions.

**Agent response (summary):** The agent read the assignment brief, TEAM-PLAN.md (feature 4), the recipe page and Austin's Gemini feature, which it used as the pattern to follow. It flagged a conflict before writing any code. The brief's Team Spine says every API feature must be **called from the server** (#2) and **save something** (#3). The plan's Web Speech card does neither: Web Speech only runs in the browser, and the card says "Store: nothing". It asked how to handle this, whether I had `.env.local`, and how far to take the GitHub workflow.

**Prompt 2** (my answers)
> how expensive are the server TTS API + web speech mic? and what is the difference in terms of the features associated?
> *(.env.local: not yet. GitHub: Issue + branch + PR.)*

**Agent response (summary):** It looked up current prices and compared them. Saving each step's audio means we pay per recipe, not per user. The whole library is about 330 recipes × ~1,200 characters ≈ 400,000 characters, once.
- Google Cloud TTS: about $0 inside its free tier, but it needs a billing card.
- OpenAI `tts-1`: $15 per 1M characters, so about $6 once.

Voice commands work the same either way, because they stay on the browser's Web Speech API. The differences are a consistent natural voice on every device, and meeting spine rules #2 and #3. The costs are an API key, a migration, and a short delay the first time a step is played.

**Prompt 3**
> OpenAI TTS + Web Speech mic

**Agent response (summary):** Before building the cache, it asked who should be allowed to write to it. With only the public Supabase key, any logged-in user could replace the shared audio directly. The two options were a shared cache written only by the server with the Supabase secret key, or a per-user cache, which is safe without a new key but costs about $200 at 1,000 users.

**Prompt 4**
> Shared cache, server secret key

**Agent response (summary):** The agent built the feature:

- **Server** (`src/lib/tts-core.ts`, `src/lib/tts.ts`, `src/app/api/step-audio/route.ts`): `GET /api/step-audio?recipe=ID&step=N` only works for logged-in users. It loads the recipe through Row Level Security and takes the step text **from the saved recipe, never from the browser**, so nobody can use our OpenAI key to read out anything else. It sends the text to OpenAI (`OPENAI_API_KEY`, with the model and voice as settings) and saves the MP3. The fingerprint is a SHA-256 of model + voice + text. Next time, by any user, the saved copy is served. An edited step or a new voice gets new audio.
- **Database** (`supabase/migrations/009_step_audio.sql`): a `step_audio` table and a private `step-audio` bucket. RLS is on with no policies, so only the server (`src/lib/supabase/admin.ts`, `SUPABASE_SECRET_KEY`) can write.
- **Screen** (`src/app/recipes/[id]/hands-free.tsx`): a **Hands-free mode** button on every recipe page. It opens one large step at a time ("Step 2 of 6"), with Back, Repeat, Next and Stop buttons that always work. The browser's SpeechRecognition listens for "next", "back", "repeat" and "stop". It is **stopped while the app speaks** and restarted after. "Next" on the last step says "This is the last step." The privacy note is on screen before the microphone turns on. A denied microphone, or a browser without voice recognition (Firefox), shows a message, and the buttons still work. If our audio can't load, the browser's own voice reads the step.
- **Tests:** `tests/hands-free.spec.ts` is the plan's test 4. `tests/tts.spec.ts` covers the server code: the cache pays once, edited text gets new audio, a failed save still plays, OpenAI errors, step splitting and command words.

## Problems and decisions along the way

- **Plan vs. spine rules:** the plan's API card (Web Speech for both reading and listening, nothing stored) didn't meet spine rules #2 and #3. I chose to move the reading voice to OpenAI on our server and save the audio. The listening stays on Web Speech, as planned. This goes in the Plan vs. Reality table at the end.
- **Shared cache needs the secret key:** I chose one shared copy per step (cheapest) over a per-user cache. Isabella needs to add `SUPABASE_SECRET_KEY` to Vercel. Without it, steps are still read aloud, just not saved.
- **Fake audio in the test:** the first version of the test sent "fake mp3" bytes. The browser refused to play them and quietly switched to its own voice, so the test passed without proving our audio played. The test now sends a real silent WAV file and checks that the "Using your browser's voice" message is **not** shown.
- **No false commands, tested:** the fake microphone in the test only hears while it is switched on. If the app ever listened while speaking, the order of events would change and the test would fail.

## Still to do

- Isabella runs migration `009` and adds `OPENAI_API_KEY` and `SUPABASE_SECRET_KEY` to Vercel. I share my OpenAI key with her in private, never on GitHub.
- Run `tests/hands-free.spec.ts` with a real `.env.local`. It needs a Supabase account, so it couldn't run in this session. It was run against the same component on a temporary demo page, and passed.
- Check on the live site and a real phone. Austin reviews with the main path and the edge case (deny the microphone).
