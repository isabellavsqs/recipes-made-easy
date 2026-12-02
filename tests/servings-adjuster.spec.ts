import { expect, test } from "@playwright/test";
import { annotateInstructions, formatAdjusted, scaleAmount, stepServings } from "../src/lib/servings.ts";
import { newEmail, signUp } from "./helpers";

// Test 5 (TEAM-PLAN.md §5, Isabella, extra test): servings adjuster.
//
// Given a recipe for 4 servings uses 200 g of rice, 2 eggs and salt with no
// amount, and its step says "Add 2 cups of water.", when I click + to get 5
// servings, then the page shows 250 g of rice, 2.5 eggs, salt still with no
// amount, and "Add 2 cups of water (4 servings)."

test("Clicking + from 4 to 5 servings adjusts the amounts, not the steps", async ({ page }) => {
  const title = `Servings test ${Date.now()}`;
  await signUp(page, newEmail("servings"));

  // A recipe of my own, for 4 servings.
  await page.goto("/recipes/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Servings").fill("4");
  const ingredients: [string, string, string][] = [
    ["200", "g", "rice"],
    ["2", "", "eggs"],
    ["", "", "salt"],
  ];
  for (const [i, [amount, unit, name]] of ingredients.entries()) {
    if (i > 0) await page.getByRole("button", { name: "+ Add ingredient" }).click();
    await page.getByLabel(`Ingredient ${i + 1} amount`).fill(amount);
    await page.getByLabel(`Ingredient ${i + 1} unit`).fill(unit);
    await page.getByLabel(`Ingredient ${i + 1} name`).fill(name);
  }
  await page.getByLabel("Instructions").fill("1. Add 2 cups of water.\n2. Cook the rice for 15 minutes.");
  await page.locator("main").getByRole("button", { name: "Save recipe" }).click();
  await expect(page).toHaveURL(/\/recipes\/\d+$/);
  const recipeUrl = page.url();

  try {
    const list = page.getByRole("list", { name: "Ingredients" });
    const servings = page.getByRole("group", { name: "Servings" });
    await expect(servings).toContainText("4 servings");
    await expect(list.getByRole("listitem")).toHaveText(["200 g rice", "2 eggs", "salt"]);

    // When I click + to get 5 servings…
    await page.getByRole("button", { name: "More servings" }).click();

    // …then the amounts are adjusted, salt still has no amount…
    await expect(servings).toContainText("5 servings");
    await expect(list.getByRole("listitem")).toHaveText(["250 g rice", "2.5 eggs", "salt"]);

    // …and the step keeps its amount, with the recipe's servings after it.
    // (The step with only a time gets nothing.)
    const steps = page.getByRole("heading", { name: "Instructions" }).locator("xpath=../..").locator("p");
    await expect(steps).toContainText("Add 2 cups of water (4 servings).");
    await expect(steps).toContainText("Cook the rice for 15 minutes.");
    await expect(steps).not.toContainText("minutes (4 servings)");

    // Going back down shows exactly the original amounts.
    await page.getByRole("button", { name: "Fewer servings" }).click();
    await expect(list.getByRole("listitem")).toHaveText(["200 g rice", "2 eggs", "salt"]);
  } finally {
    // Clean up the test recipe. A failed clean-up is only logged.
    try {
      await page.goto(recipeUrl);
      await page.getByRole("button", { name: "Delete" }).click();
      await page.getByRole("button", { name: "Yes, delete" }).click();
      await expect(page).toHaveURL(/\/recipes$/);
    } catch (error) {
      console.warn("Clean-up failed:", error);
    }
  }
});

// The rules behind the page, without a browser: the math, the buttons and
// which sentences get "(4 servings)".
test("Servings rules: math, limits and which step sentences are marked", () => {
  // Always from the original amount: 200 g for 4 → 250 g for 5, 2 eggs → 2.5.
  expect(formatAdjusted(scaleAmount(200, 4, 5))).toBe("250");
  expect(formatAdjusted(scaleAmount(2, 4, 5))).toBe("2.5");
  // At most 2 digits after the point.
  expect(formatAdjusted(scaleAmount(1, 3, 1))).toBe("0.33");

  // The buttons stop at 1 and 100; a plan at 1.5 goes to 2 or 1.
  expect(stepServings(1, -1)).toBe(1);
  expect(stepServings(100, 1)).toBe(100);
  expect(stepServings(1.5, 1)).toBe(2);
  expect(stepServings(1.5, -1)).toBe(1);

  const mark = (text: string, names: string[] = []) => annotateInstructions(text, 4, names);
  // Ingredient amounts get the original servings, before the full stop.
  expect(mark("Add 2 cups of water.")).toBe("Add 2 cups of water (4 servings).");
  expect(mark("Soak the saffron in 3 1/2 tbsp of hot water.")).toBe(
    "Soak the saffron in 3 1/2 tbsp of hot water (4 servings).",
  );
  expect(mark("Beat 2 eggs.", ["eggs"])).toBe("Beat 2 eggs (4 servings).");
  // Times, temperatures, sizes and amounts per item are ignored.
  expect(mark("Cook for 2 minutes.")).toBe("Cook for 2 minutes.");
  expect(mark("Bake at 350°F (180°C).")).toBe("Bake at 350°F (180°C).");
  expect(mark("Use a 9-inch pan.")).toBe("Use a 9-inch pan.");
  expect(mark("Pour 1/2 cup per jar.")).toBe("Pour 1/2 cup per jar.");
  expect(mark("Cut it into 4 pieces.")).toBe("Cut it into 4 pieces.");
  // Each sentence and each line is checked on its own; "1." stays in front.
  expect(mark("1. Boil the water. Add 400g pasta.\n2. Drain.")).toBe(
    "1. Boil the water. Add 400g pasta (4 servings).\n2. Drain.",
  );
  expect(annotateInstructions("Add 1 tbsp of oil.", 1)).toBe("Add 1 tbsp of oil (1 serving).");
});

// Main path on a meal plan (TEAM-PLAN §6). Needs migration 008.
test("On a meal plan, + updates the shopping list, is saved, and the recipe page starts there", async ({ page }) => {
  await signUp(page, newEmail("servings-plan"));

  // A 1-day plan for 2: one recipe, 2 portions.
  await page.goto("/meal-prep");
  await page.getByLabel("Servings per meal").fill("2");
  await page.getByLabel("Days").fill("1");
  await page.getByLabel("Cooking time (minutes)").fill("600");
  await page.getByRole("button", { name: "Make my plan" }).click();
  await expect(page).toHaveURL(/\/meal-prep\/\d+$/);
  const planUrl = page.url();

  try {
    const stepper = page.getByRole("group", { name: /^Servings of / });
    await expect(stepper).toHaveCount(1);
    const start = Number((await stepper.locator("output").innerText()).split(" ")[0]);
    const shopping = page.getByRole("heading", { name: "Shopping list" }).locator("xpath=..").locator("ul");
    const listBefore = await shopping.innerText();

    // + is saved, and the shopping list is scaled to it.
    const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
    await stepper.getByRole("button", { name: "More servings" }).click();
    await saved;
    await expect(stepper).toContainText(`${Math.floor(start) + 1} servings`);
    await expect(shopping).not.toHaveText(listBefore);

    // Reload: the choice is still there.
    await page.reload();
    await expect(stepper).toContainText(`${Math.floor(start) + 1} servings`);

    // The recipe page opened from the plan starts at the same servings.
    await page.getByRole("heading", { level: 2 }).getByRole("link").first().click();
    await expect(page).toHaveURL(/\/recipes\/\d+\?plan=\d+$/);
    await expect(page.getByRole("group", { name: "Servings" })).toContainText(`${Math.floor(start) + 1} servings`);
    await page.getByRole("link", { name: "← Your meal prep plan" }).click();

    // Going below the 2 portions the plan needs shows a warning.
    const fewer = stepper.getByRole("button", { name: "Fewer servings" });
    while (await fewer.isEnabled()) {
      const done = page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
      await fewer.click();
      await done;
    }
    await expect(stepper).toContainText("1 serving");
    await expect(page.getByText("That's fewer than the 2 portions this plan needs.")).toBeVisible();
  } finally {
    try {
      await page.goto(planUrl);
      await page.getByRole("button", { name: "Delete" }).click();
      await page.getByRole("button", { name: "Yes, delete" }).click();
    } catch (error) {
      console.warn("Clean-up failed:", error);
    }
  }
});

// Edge case (TEAM-PLAN §6): editing the servings of my own recipe warns me,
// but I can still save.
test("Changing the servings in the Edit form shows a warning and still saves", async ({ page }) => {
  const title = `Servings edit test ${Date.now()}`;
  await signUp(page, newEmail("servings-edit"));
  await page.goto("/recipes/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Servings").fill("4");
  await page.getByLabel("Ingredient 1 amount").fill("200");
  await page.getByLabel("Ingredient 1 unit").fill("g");
  await page.getByLabel("Ingredient 1 name").fill("rice");
  await page.getByLabel("Instructions").fill("1. Cook the rice.");
  // A new recipe has no warning.
  await expect(page.getByText("You changed the servings.")).toHaveCount(0);
  await page.locator("main").getByRole("button", { name: "Save recipe" }).click();
  await expect(page).toHaveURL(/\/recipes\/\d+$/);
  const recipeUrl = page.url();

  try {
    await page.goto(`${recipeUrl}/edit`);
    await expect(page.getByText("You changed the servings.")).toHaveCount(0);
    await page.getByLabel("Servings").fill("6");
    await expect(
      page.getByText("You changed the servings. Check that you also adjusted the ingredient amounts."),
    ).toBeVisible();
    await page.locator("main").getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(/\/recipes\/\d+$/);
    // Saved: 6 servings, and the amounts are as the user left them.
    await expect(page.getByRole("group", { name: "Servings" })).toContainText("6 servings");
    await expect(page.getByRole("list", { name: "Ingredients" }).getByRole("listitem")).toHaveText(["200 g rice"]);
  } finally {
    try {
      await page.goto(recipeUrl);
      await page.getByRole("button", { name: "Delete" }).click();
      await page.getByRole("button", { name: "Yes, delete" }).click();
    } catch (error) {
      console.warn("Clean-up failed:", error);
    }
  }
});
