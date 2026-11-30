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

*The two review comments that changed the code the most, with links, and what would have shipped without them.*

### The hard part

*What was hardest about building in an app most of us didn't write, including Isabella's view as the owner. Point to specific files, PRs or conflicts.*
