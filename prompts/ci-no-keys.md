# Prompt log: CI without secrets (GitHub Actions)

Branch: `ci/quick-tests` · Agent: Claude Code · Member: Austin

## Prompts

**Prompt 1**
> Please make a new PR for CI that doesn't require the secrets. I will go ahead and get that merged by another team member in case we can't get those codes in on time.

**Agent response (summary):** The agent split our 33 tests: 24 need no keys, and 9 sign up real users in Supabase. It added a workflow that runs lint, the type check and the 24 on every pull request into `main` and after each merge.

## Decisions

- **Separate from #82**, which runs all the tests but needs two Supabase secrets. The two can both be merged.
- **The 9 browser tests are listed by name as left out**, so a new test runs on GitHub unless someone chooses to leave it out.
