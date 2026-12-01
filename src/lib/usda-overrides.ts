// Ingredients whose USDA match we chose by hand (TEAM-PLAN.md feature 2).
// The rules in usda-core.ts find most matches on their own. These are the
// ones where USDA's search picks the wrong food (a deli product, a
// reduced-sodium version...) or finds nothing because the recipe's name is
// different from USDA's. Checked before any search, so they also save requests.
//
// To add one: search https://fdc.nal.usda.gov (filter "SR Legacy"), copy the
// food's FDC id and name, and add a line. Keys are lowercase ingredient names.

export const USDA_OVERRIDES: Record<string, { fdcId: number; usda: string }> = {
  rice: { fdcId: 169756, usda: "Rice, white, long-grain, regular, raw, unenriched" },
  "white rice": { fdcId: 169756, usda: "Rice, white, long-grain, regular, raw, unenriched" },
  "basmati rice": { fdcId: 169756, usda: "Rice, white, long-grain, regular, raw, unenriched" },
  "jasmine rice": { fdcId: 169756, usda: "Rice, white, long-grain, regular, raw, unenriched" },
  "chicken breast": { fdcId: 171077, usda: "Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw" },
  "soy sauce": { fdcId: 174277, usda: "Soy sauce made from soy and wheat (shoyu)" },
  "canned diced tomatoes": { fdcId: 170051, usda: "Tomatoes, red, ripe, canned, packed in tomato juice" },
  // Added after Isabella's review of PR #60
  masarepa: { fdcId: 169694, usda: "Corn flour, masa, enriched, white" },
};

// Weight of one piece, chosen by hand, for foods where USDA only has a
// slice: "1 crusty bread" in a recipe means a roll, not a slice.
export const GRAMS_PER_PIECE: Record<string, number> = {
  "crusty bread": 80, // one bread roll
  baguette: 250, // one whole baguette
  "cuban bread": 250,
  ciabatta: 250,
  shrimp: 15, // one large shrimp (USDA only gives ounces)
};

export function findOverride(ingredient: string) {
  return USDA_OVERRIDES[ingredient.trim().toLowerCase()] ?? null;
}

// Synonyms: what to search USDA for instead of the recipe's own name.
// USDA names foods differently ("red onion" is "Onions, raw"; "penne" is
// "Pasta, dry"), and for some names its first answer is the wrong food
// ("sardines" gave sardine OIL, "milk" gave buttermilk). These were found by
// reviewing every match in scripts/nutrition/matches.json by hand.
// The search words must all appear in the USDA food's name.
export const USDA_SYNONYMS: Record<string, string> = {
  // Wrong food picked by the plain search
  "almond milk": "almond milk unsweetened",
  bacon: "pork cured bacon unprepared",
  beef: "beef ground 85% lean meat 15% fat raw",
  "beef broth": "soup stock beef home-prepared",
  "beef gravy": "gravy beef canned ready-to-serve",
  bread: "bread white commercially prepared",
  "bread flour": "wheat flour white bread enriched",
  "brown sugar": "sugars brown",
  "canned beans": "beans white mature seeds canned",
  "black beans": "beans black turtle mature seeds canned",
  "celery salt": "salt table",
  "onion salt": "salt table",
  "cheese curds": "cheese cheddar",
  "chicken broth": "soup chicken broth ready-to-serve",
  "chicken drumsticks": "chicken broilers or fryers drumstick meat and skin raw",
  "chicken thighs": "chicken broilers or fryers thigh meat and skin raw",
  chickpeas: "chickpeas garbanzo beans mature seeds canned",
  "chinese long beans": "yardlong bean raw",
  "cottage cheese": "cheese cottage creamed large or small curd",
  cream: "cream fluid heavy whipping",
  fries: "potatoes french fried frozen",
  "greek yogurt": "yogurt greek plain whole milk",
  "green chilies": "peppers hot chili green raw",
  ham: "ham sliced regular",
  "kidney beans": "beans kidney red mature seeds canned",
  mayonnaise: "salad dressing mayonnaise regular",
  milk: "milk whole 3.25% milkfat",
  mushrooms: "mushrooms white raw",
  parsley: "parsley fresh",
  pork: "pork fresh loin whole separable lean and fat raw",
  potatoes: "potatoes flesh and skin raw",
  prunes: "plums dried prunes uncooked",
  radish: "radishes raw",
  "raw vegetables": "vegetables mixed frozen unprepared",
  "red wine": "alcoholic beverage wine table red",
  salsa: "sauce salsa ready-to-serve",
  sardines: "fish sardine atlantic canned in oil drained solids with bone",
  sausages: "sausage italian pork mild raw", // USDA has no plain raw pork sausage
  "shredded cheese": "cheese cheddar",
  "smoked salmon": "fish salmon chinook smoked",
  "sour cream": "cream sour cultured",
  spaghetti: "pasta dry enriched",
  squash: "squash summer all varieties raw",
  sugar: "sugars granulated",
  tomatoes: "tomatoes red ripe raw year round average",
  "vegetable oil": "oil canola",
  vinegar: "vinegar distilled",
  walnuts: "nuts walnuts english",
  yeast: "leavening agents yeast baker's active dry",

  // Named differently in USDA (no match before)
  "ground cumin": "spices cumin seed",
  "fresh ginger": "ginger root raw",
  "ginger paste": "ginger root raw",
  "ginger garlic paste": "ginger root raw",
  galangal: "ginger root raw",
  "red bell pepper": "peppers sweet red raw",
  "yellow bell pepper": "peppers sweet yellow raw",
  "green bell pepper": "peppers sweet green raw",
  "bell pepper": "peppers sweet green raw",
  "roasted red peppers": "peppers sweet red canned",
  "red onion": "onions raw",
  "fresh mint": "spearmint fresh",
  "dried mint": "spearmint dried",
  "red pepper flakes": "spices pepper red or cayenne",
  "dried red chilies": "spices chili powder",
  "ground coriander": "spices coriander seed",
  breadcrumbs: "bread crumbs dry grated plain",
  "panko breadcrumbs": "bread crumbs dry grated plain",
  "cherry tomatoes": "tomatoes red ripe raw year round average",
  "plum tomatoes": "tomatoes red ripe raw year round average",
  "bay leaves": "spices bay leaf",
  "garam masala": "spices curry powder",
  "smoked paprika": "spices paprika",
  "dijon mustard": "mustard prepared yellow",
  "english mustard": "mustard prepared yellow",
  "wholegrain mustard": "mustard prepared yellow",
  "scotch bonnet pepper": "peppers hot chili red raw",
  jalapeño: "peppers jalapeno raw",
  "poblano pepper": "peppers hot chili green raw",
  "apple cider vinegar": "vinegar cider",
  "white vinegar": "vinegar distilled",
  "rice vinegar": "vinegar distilled",
  "white wine vinegar": "vinegar red wine",
  "sherry vinegar": "vinegar red wine",
  "cannellini beans": "beans white mature seeds canned",
  "butter beans": "lima beans large mature seeds canned",
  "creme fraiche": "cream sour cultured",
  "black olives": "olives ripe canned",
  "kalamata olives": "olives ripe canned",
  "pitted black olives": "olives ripe canned",
  "brown lentils": "lentils raw",
  "green lentils": "lentils raw",
  "salmon fillet": "fish salmon atlantic farmed raw",
  "white fish fillets": "fish cod atlantic raw",
  "salt cod": "fish cod atlantic dried and salted",
  "anchovy fillet": "fish anchovy european canned in oil",
  "whole cloves": "spices cloves ground",
  "cinnamon stick": "spices cinnamon ground",
  "ground cardamom": "spices cardamom",
  "star anise": "spices anise seed",
  "italian seasoning": "spices oregano dried",
  "bean sprouts": "mung beans mature seeds sprouted raw",
  baguette: "bread french or vienna",
  ciabatta: "bread french or vienna",
  "crusty bread": "bread french or vienna",
  "cuban bread": "bread french or vienna",
  lemongrass: "lemon grass citronella raw",
  "tamarind paste": "tamarinds raw",
  "bok choy": "cabbage chinese pak-choi raw",
  "filo pastry": "phyllo dough",
  ketchup: "catsup",
  mirin: "alcoholic beverage rice sake",
  "shaoxing wine": "alcoholic beverage rice sake",
  "dark soy sauce": "soy sauce made from soy and wheat shoyu",
  "baby spinach": "spinach raw",
  "corn on the cob": "corn sweet yellow raw",
  "cremini mushrooms": "mushrooms brown italian or crimini raw",
  "wild mushrooms": "mushrooms white raw",
  "elbow macaroni": "pasta dry enriched",
  "ditalini pasta": "pasta dry enriched",
  farfalle: "pasta dry enriched",
  fettuccine: "pasta dry enriched",
  linguine: "pasta dry enriched",
  penne: "pasta dry enriched",
  rigatoni: "pasta dry enriched",
  "lasagne sheets": "pasta dry enriched",
  "cannelloni tubes": "pasta dry enriched",
  "vermicelli pasta": "pasta dry enriched",
  ghee: "butter oil anhydrous",
  "monterey jack cheese": "cheese monterey",
  "colby jack cheese": "cheese monterey",
  pecorino: "cheese romano",
  mascarpone: "cheese cream",
  "stilton cheese": "cheese blue",
  "emmental cheese": "cheese swiss",
  "orange zest": "orange peel raw",
  "lemon zest": "lemon peel raw",
  "paella rice": "rice white medium-grain raw unenriched",
  "palm sugar": "sugars brown",
  "water chestnut": "waterchestnuts chinese canned",
  "rolled oats": "cereals oats regular and quick not fortified dry",
  "self-raising flour": "wheat flour white all-purpose self-rising enriched",
  "tempura flour": "wheat flour white all-purpose enriched",
  "snow peas": "peas edible-podded raw",
  "soya milk": "soymilk original and vanilla unfortified",
  "pumpkin puree": "pumpkin canned without salt",
  "dried chickpeas": "chickpeas garbanzo beans mature seeds raw",
  "black eyed peas": "cowpeas common blackeyes crowder southern mature seeds raw",
  "toor dal": "pigeon peas red gram mature seeds raw",
  "red snapper": "fish snapper mixed species raw",
  pilchards: "fish sardine atlantic canned in oil drained solids with bone",
  "hard taco shells": "taco shells baked",
  "shortcrust pastry": "pie crust standard-type frozen ready-to-bake",
  "daikon radish": "radishes oriental raw",
  "japanese eggplant": "eggplant raw",
  "thai basil": "basil fresh",
  "pork back ribs": "pork fresh backribs separable lean and fat raw",
  yuca: "cassava raw",
  "white yam": "yam raw",
  "white asparagus": "asparagus raw",
  "vine leaves": "grape leaves raw",
  "egg wash": "egg whole raw fresh",
  // Added after Isabella's review of PR #60. USDA has no manchego: Romano is
  // the closest (also a hard sheep's-milk cheese).
  manchego: "cheese romano",
  "broad beans": "broadbeans fava beans mature seeds canned",
  "serrano ham": "pork cured ham boneless regular unheated",
};

export function findSynonym(ingredient: string): string | null {
  return USDA_SYNONYMS[ingredient.trim().toLowerCase()] ?? null;
}
