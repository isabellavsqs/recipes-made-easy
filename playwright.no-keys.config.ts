import { defineConfig } from "@playwright/test";

// The tests that need no keys, browser or running app. GitHub runs them on
// every pull request (.github/workflows/quick-tests.yml).
// Run with: npx playwright test --config playwright.no-keys.config.ts

// The tests that sign up real users, so they need the Supabase values.
// playwright.with-keys.config.ts runs exactly these, and this file runs all
// the others. A new test runs here unless it is added to this list.
export const NEEDS_KEYS = [
  // Files where every test signs up a user
  /dashboard-starred\.spec\.ts/,
  /data-isolation\.spec\.ts/,
  /fridge-photo\.spec\.ts/,
  /hands-free\.spec\.ts/,
  /themealdb\.spec\.ts/,
  // Tests that sign up a user, in files that also have tests without one
  /On the recipe page, \+ changes the rice/, // nutrition.spec.ts
  /Clicking \+ from 4 to 5 servings/, // servings-adjuster.spec.ts
  /On a meal plan, \+ updates the shopping list/, // servings-adjuster.spec.ts
  /Changing the servings in the Edit form/, // servings-adjuster.spec.ts
];

export default defineConfig({
  testDir: "./tests",
  grepInvert: NEEDS_KEYS,
  // A leftover test.only would skip every other test, so it fails on GitHub
  forbidOnly: !!process.env.CI,
  workers: 1,
  reporter: "list",
});
