# Prompt log: tests in CI (GitHub Actions)

Branch: `ci/run-tests` · Agent: Claude Code · Member: Austin

## Prompts

**Prompt 1**
> Can you please explain what CI is in this context?

**Agent response (summary):** CI means GitHub runs our tests automatically on every pull request. We had none: the only checks were Vercel's, which show that the site builds, not that features work. CI would have caught the broken fridge photo test that reached `main` in #55.

**Prompt 2**
> Please build the CI PR with the explanation of why we need the PR, and instructions for Isabella to add the supabase secrets to our github repository, why they are needed, and why she is the only one who can do it.

**Agent response (summary):** The agent checked which environment values the tests use. Gemini, OpenAI and USDA are faked, so only the two public Supabase values are needed, not the secret key. It added `.github/workflows/tests.yml`: lint, type check and all Playwright tests, on every pull request into `main` and after each merge.

**Prompt 3**
> Please update 82 to only incorporate the keys and the tests that the keys need. It should add to PR #83.

**Agent response (summary):** #83 already runs lint, the type check and the 24 tests that need no keys. The agent changed this branch to build on it: it now runs only the 9 tests that sign up real users, with the two Supabase secrets. Both use one shared list, so every test runs in exactly one of the two checks.

## Decisions

- **A missing secret fails with a clear message**, so a red X isn't mistaken for a broken feature.
- **No test report is uploaded:** traces can contain login sessions, and the repo was public when this was written.
