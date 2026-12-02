import { defineConfig } from "@playwright/test";
import allTests from "./playwright.config";
import { NEEDS_KEYS } from "./playwright.no-keys.config";

// Only the tests that sign up real users, in a real browser. GitHub runs them
// on every pull request (.github/workflows/browser-tests.yml), with the
// Supabase values from the repository secrets.
// Run with: npx playwright test --config playwright.with-keys.config.ts
export default defineConfig({
  ...allTests,
  grep: NEEDS_KEYS,
  forbidOnly: !!process.env.CI,
  reporter: "list",
});
