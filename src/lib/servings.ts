// Servings adjuster (TEAM-PLAN.md feature 5): the math and the text rules.
// Pure functions, used by the recipe page, the meal prep plan, hands-free
// mode (on the server) and the tests.

export const SERVINGS_LIMITS = { min: 1, max: 100 } as const;

// New amount = original amount ÷ original servings × chosen servings. Always
// from the original amount, so many clicks never add rounding errors.
export function scaleAmount(quantity: number, baseServings: number, servings: number): number {
  return (quantity / baseServings) * servings;
}

// Amounts as written in the recipe: 1.5 -> "1 1/2", 0.33 -> "1/3"; amounts
// without a common fraction stay decimals.
const FRACTIONS: [number, string][] = [
  [1 / 8, "1/8"], [1 / 4, "1/4"], [1 / 3, "1/3"], [1 / 2, "1/2"], [2 / 3, "2/3"], [3 / 4, "3/4"],
];
export function formatQuantity(quantity: number) {
  const whole = Math.floor(quantity);
  const rest = quantity - whole;
  if (rest < 0.01) return String(whole);
  const fraction = FRACTIONS.find(([value]) => Math.abs(value - rest) < 0.02)?.[1];
  if (!fraction) return String(Math.round(quantity * 100) / 100);
  return whole ? `${whole} ${fraction}` : fraction;
}

// Adjusted amounts: a decimal number with at most 2 digits after the point
// ("1.25", "2.5", "250"), on the recipe page and in the shopping list.
export function formatAdjusted(quantity: number): string {
  return String(Math.round(quantity * 100) / 100);
}

// + goes to the next whole number and − to the previous one, from 1 to 100.
// A plan can start at part of a serving: from 1.5, + gives 2 and − gives 1.
export function stepServings(servings: number, direction: 1 | -1): number {
  const next = direction === 1 ? Math.floor(servings) + 1 : Math.ceil(servings) - 1;
  return Math.min(SERVINGS_LIMITS.max, Math.max(SERVINGS_LIMITS.min, next));
}

export const canStep = (servings: number, direction: 1 | -1) =>
  direction === 1 ? servings < SERVINGS_LIMITS.max : servings > SERVINGS_LIMITS.min;

export const servingsLabel = (servings: number) =>
  `${formatAdjusted(servings)} ${servings === 1 ? "serving" : "servings"}`;

// --- Amounts in the steps -----------------------------------------------------
//
// Amounts in the steps are not adjusted. Instead, each sentence with an
// ingredient amount ends with the recipe's original servings:
// "Add 2 cups of water (4 servings)." The saved text never changes.

const NUM = String.raw`(?:\d+(?:[.,]\d+)?(?:\s+\d+\/\d+)?|\d+\/\d+|[½¼¾⅓⅔⅛])`;
// "2", "1.5", "1 1/2", "½", and ranges like "2-3" or "2 to 3".
const AMOUNT = String.raw`${NUM}(?:\s*(?:-|–|to)\s*${NUM})?`;

// Units of ingredients (not times, temperatures or sizes).
const UNITS = [
  "cups?", "c", "tbsps?", "tbs", "tablespoons?", "tsps?", "teaspoons?",
  "g", "grams?", "kg", "kilos?", "kilograms?", "ml", "millilit(?:er|re)s?", "l", "lit(?:er|re)s?",
  "oz", "ounces?", "fl\\.? ?oz", "lbs?", "pounds?", "pints?", "quarts?",
  "pinch(?:es)?", "dash(?:es)?", "drops?", "handfuls?", "knobs?",
  "cloves?", "cans?", "tins?", "jars?", "packages?", "packets?", "packs?", "sticks?",
  "slices?", "pieces?", "bunch(?:es)?", "sprigs?", "stalks?", "heads?", "leaves", "fillets?",
  "strips?", "sheets?", "cubes?", "scoops?",
].join("|");

// Words that make a number something other than an ingredient amount.
const NOT_AMOUNT = new RegExp(
  String.raw`^\s*(?:-\s*)?(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|h\b|days?|nights?|weeks?|°|º|degrees?|[cf]\b|inch(?:es)?|in\b|cm|mm|centimet(?:er|re)s?|"|x\s*\d)`,
  "i",
);
// "1/2 cup per jar", "1 tsp of filling on each": amounts per item are
// ignored. ("1 tbsp each of salt and sugar" is still an amount.)
const PER_ITEM = /^[^.;]{0,30}?\b(?:per|apiece|(?:in|on|into|onto|to|for|of) each)\b/i;
// "cut into 4 pieces", "step 2": not amounts.
const BEFORE_NOT_AMOUNT = /\b(?:into|step|steps|serves|makes)\s*$/i;

const singular = (word: string) =>
  word.toLowerCase().replace(/(oes|ches|shes|sses|xes)$/, (m) => m.slice(0, -2)).replace(/(?<!s)s$/, "");

// True if the sentence has at least one ingredient amount: a number followed
// by a unit ("2 cups", "400g") or by one of the recipe's ingredients
// ("2 eggs", "3 large onions").
export function hasIngredientAmount(sentence: string, ingredientNames: string[] = []): boolean {
  const heads = new Set(
    ingredientNames
      .map((name) => name.trim().split(/\s+/).pop() ?? "")
      .filter((word) => word.length >= 3)
      .map(singular),
  );
  const amount = new RegExp(String.raw`(?<![\w.,/])${AMOUNT}`, "g");
  for (const match of sentence.matchAll(amount)) {
    const before = sentence.slice(0, match.index);
    const after = sentence.slice(match.index + match[0].length);
    if (BEFORE_NOT_AMOUNT.test(before) || NOT_AMOUNT.test(after)) continue;

    const unit = new RegExp(String.raw`^\s*(?:${UNITS})\b\.?`, "i").exec(after);
    let rest: string | null = null;
    if (unit) {
      rest = after.slice(unit[0].length);
    } else {
      // Up to two describing words, then an ingredient: "2 large eggs".
      const words = /^\s*((?:[a-z-]+\s+){0,2}?)([a-z]+)\b/i.exec(after);
      if (words && heads.has(singular(words[2]))) rest = after.slice(words[0].length);
    }
    if (rest !== null && !PER_ITEM.test(rest)) return true;
  }
  return false;
}

// Adds "(4 servings)" at the end of each sentence with an ingredient amount.
// Works line by line, so each line stays one step for hands-free mode.
export function annotateInstructions(
  instructions: string,
  baseServings: number,
  ingredientNames: string[] = [],
): string {
  const note = ` (${servingsLabel(baseServings)})`;
  return instructions
    .split(/(\r?\n)/)
    .map((line) => {
      // Keep a leading "1." or "2)" out of the sentence check.
      const [, prefix, text] = /^(\s*(?:\d+\s*[.)]\s+)?)([\s\S]*)$/.exec(line)!;
      const sentences = text.split(/(?<=[.!?]["')]?)(\s+)/);
      return (
        prefix +
        sentences
          .map((sentence) => {
            if (!sentence.trim() || !hasIngredientAmount(sentence, ingredientNames)) return sentence;
            if (sentence.includes(note.trim())) return sentence;
            const end = /([.!?:;]+["')]?)$/.exec(sentence);
            return end ? sentence.slice(0, end.index) + note + end[1] : sentence + note;
          })
          .join("")
      );
    })
    .join("");
}
