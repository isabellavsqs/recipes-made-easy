import { defineConfig } from "@playwright/test";

// The tests that need no keys, browser or running app. GitHub runs them on
// every pull request (.github/workflows/quick-tests.yml).
// Run with: npx playwright test --config playwright.no-keys.config.ts
//
// The tests left out sign up real users, so they need the Supabase values in
// .env.local. Run those with: npm test
// New tests run here unless they are added to one of these lists.
export default defineConfig({
  testDir: "./tests",
  // Files where every test signs up a user
  testIgnore: [
    "dashboard-starred.spec.ts",
    "data-isolation.spec.ts",
    "fridge-photo.spec.ts",
    "hands-free.spec.ts",
    "themealdb.spec.ts",
  ],
  // Tests that sign up a user, in files that also have tests without one
  grepInvert: [
    /On the recipe page, \+ changes the rice/, // nutrition.spec.ts
    /Clicking \+ from 4 to 5 servings/, // servings-adjuster.spec.ts
    /On a meal plan, \+ updates the shopping list/, // servings-adjuster.spec.ts
    /Changing the servings in the Edit form/, // servings-adjuster.spec.ts
  ],
  // A leftover test.only would skip every other test, so it fails on GitHub
  forbidOnly: !!process.env.CI,
  workers: 1,
  reporter: "list",
});
