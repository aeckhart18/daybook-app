import { inferMealType } from '@/lib/date';
import { FOOD_TABLE_BY_SPECIFICITY, type FoodTableEntry } from '@/lib/foodTable';
import { searchUsdaFood, type UsdaFoodMatch } from '@/lib/usda';
import type { FoodEntry, ParsedFoodEntry, SavedMeal } from '@/types';

export interface ParseContext {
  savedMeals: SavedMeal[];
  yesterdayFood: FoodEntry[];
}

// A superset of ParsedFoodEntry carrying UI-only metadata (not part of the spec's
// Food Entry shape) that only a USDA match can populate. Structurally assignable
// anywhere a plain ParsedFoodEntry is expected.
export type ParsedFoodEntryResult = ParsedFoodEntry & { sourceBrand?: string };

const DEFAULT_CONTEXT: ParseContext = { savedMeals: [], yesterdayFood: [] };

// Segments that describe meds/exercise/etc. rather than food — out of scope for v1,
// silently dropped (a documented v1 limitation, not a parsing bug).
const NON_FOOD_KEYWORDS = [
  'pill',
  'pills',
  'vitamin',
  'vitamins',
  'medication',
  'lisinopril',
  'walk',
  'walked',
  'ran',
  'run',
  'gym',
  'workout',
  'weigh',
  'weighed',
];

const FILLER_WORDS = new Set([
  'had',
  'have',
  'ate',
  'eating',
  'drank',
  'drinking',
  'having',
  'some',
  'a',
  'an',
  'of',
  'my',
  'the',
  'i',
  // Generic packaging/container words — "a can of sardines" is about the sardines,
  // not the can, and leaving these in a search query can pull in unrelated products
  // (e.g. "can" + "no salt added" once matched canned beans instead of sardines).
  'can',
  'cans',
  'jar',
  'bottle',
  'box',
  'bag',
  'package',
  'packet',
  'container',
  'tin',
  'to',
]);

const QUANTITY_PATTERN =
  /(\d+(?:\.\d+)?)\s*(oz|ounces?|g|grams?|cups?|slices?|tbsp|tablespoons?|tsp|teaspoons?|pieces?|eggs?|bananas?|apples?)\b/i;
const INDEFINITE_ARTICLE_PATTERN = /\b(a|an)\b/i;

// egg/banana/apple double as both the "unit" in the pattern above AND the food's own
// name — unlike a true unit (oz, cup, slice, ...), removing the whole match for these
// would destroy the only word identifying the food ("2 eggs" -> "" instead of "eggs").
const SELF_NAMING_UNITS = new Set(['egg', 'eggs', 'banana', 'bananas', 'apple', 'apples']);

// Real-world typical weight of "1" of a self-naming unit — used to convert a count
// ("2 eggs") into grams when a USDA match has no native per-unit serving size
// (Foundation/SR Legacy reports per 100g generically, not "per egg").
const SELF_NAMING_GRAMS: Record<string, number> = { egg: 50, banana: 118, apple: 182 };

// Spoken/casual text often uses number words instead of digits ("three eggs" rather
// than "3 eggs"), and unlike the digit+unit pattern above, the count word isn't
// necessarily adjacent to the food noun ("three hard boiled eggs") — so this is
// matched standalone and just removed from the segment, not tied to a unit word.
const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  dozen: 12,
  couple: 2,
  few: 3,
};
const WORD_NUMBER_PATTERN = new RegExp(`\\b(${Object.keys(WORD_NUMBERS).join('|')})\\b`, 'i');

// Real speech (especially voice transcripts) won't reliably have commas between
// clauses, so besides explicit connectors we also split right before these verbs —
// a zero-width lookahead keeps the verb itself in the following segment, so
// "toast drank a black coffee" still separates into "toast" / "drank a black coffee"
// even with no comma.
const VERB_BOUNDARY_WORDS = ['had', 'ate', 'eating', 'drank', 'drinking', 'took', 'having', 'went', 'walked', 'ran', 'weighed'];
const SEGMENT_PATTERN = new RegExp(
  `,|\\band\\b|\\bwith\\b|\\bthen\\b|\\balso\\b|\\n|(?=\\b(?:${VERB_BOUNDARY_WORDS.join('|')})\\b)`,
  'gi',
);

// A comma before a qualifying descriptor ("sardines in water, no salt added") isn't
// a list separator the way "eggs, toast" is — it's still describing the same food.
// Any segment starting with one of these phrases gets merged back into the segment
// before it rather than treated as a standalone (and inevitably unrecognized) item.
const CONTINUATION_PATTERN = /^(no\s+\w+|low\s+\w+|reduced\s+\w+|unsalted\b|fat.?free\b|sugar.?free\b|gluten.?free\b|packed in\b|in (water|oil|juice)\b)/i;

function segmentText(raw: string): string[] {
  const rawSegments = raw
    .split(SEGMENT_PATTERN)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);

  const merged: string[] = [];
  for (const segment of rawSegments) {
    if (merged.length > 0 && CONTINUATION_PATTERN.test(segment)) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${segment}`;
    } else {
      merged.push(segment);
    }
  }
  return merged;
}

const NON_FOOD_PATTERN = new RegExp(`\\b(${NON_FOOD_KEYWORDS.join('|')})\\b`, 'i');

function isNonFoodSegment(segment: string): boolean {
  return NON_FOOD_PATTERN.test(segment);
}

function stripFillerWords(text: string): string {
  return text
    .split(/\s+/)
    .filter((word) => word && !FILLER_WORDS.has(word.toLowerCase()))
    .join(' ')
    .trim();
}

interface ExtractedQuantity {
  quantity_label: string | null;
  amount: number | null;
  unit: string | null;
}

function extractQuantity(segment: string): { remainder: string; quantity: ExtractedQuantity } {
  const numberMatch = segment.match(QUANTITY_PATTERN);
  if (numberMatch) {
    const unit = numberMatch[2].toLowerCase();
    // For a self-naming unit, only remove the number itself so the noun stays in the
    // remainder for food matching (e.g. "2 eggs" -> remainder "eggs", not "").
    const removeLength = SELF_NAMING_UNITS.has(unit) ? numberMatch[1].length : numberMatch[0].length;
    const remainder = segment.slice(0, numberMatch.index) + segment.slice(numberMatch.index! + removeLength);
    return {
      remainder,
      quantity: { quantity_label: numberMatch[0].trim(), amount: parseFloat(numberMatch[1]), unit },
    };
  }

  const wordNumberMatch = segment.match(WORD_NUMBER_PATTERN);
  if (wordNumberMatch) {
    const amount = WORD_NUMBERS[wordNumberMatch[1].toLowerCase()];
    const remainder =
      segment.slice(0, wordNumberMatch.index) + segment.slice(wordNumberMatch.index! + wordNumberMatch[0].length);
    return { remainder, quantity: { quantity_label: String(amount), amount, unit: 'count' } };
  }

  const articleMatch = segment.match(INDEFINITE_ARTICLE_PATTERN);
  if (articleMatch) {
    // "a black coffee" — treat as one default serving, but the *label* still needs
    // user confirmation since we only inferred it from "a/an", not a stated amount.
    return { remainder: segment, quantity: { quantity_label: '1 serving', amount: 1, unit: 'serving' } };
  }

  return { remainder: segment, quantity: { quantity_label: null, amount: null, unit: null } };
}

const GRAMS_PER_OZ = 28.3495;

function computeMultiplier(quantity: ExtractedQuantity, food: FoodTableEntry): number {
  if (quantity.amount === null || quantity.unit === null) return 1;

  // Weight units always convert through the food's known grams-per-serving factor,
  // regardless of whether its own baseUnit is a weight, volume, or count measure —
  // e.g. "100g of black beans" scales against a cup's actual gram weight, not
  // against a nonsensical "100 cups."
  if (quantity.unit === 'oz' || quantity.unit.startsWith('ounce')) {
    const grams = quantity.amount * GRAMS_PER_OZ;
    return grams / food.gramsPerServing;
  }
  if (quantity.unit === 'g' || quantity.unit.startsWith('gram')) {
    return quantity.amount / food.gramsPerServing;
  }

  // Count/volume-based units (cup, slice, tbsp, egg, piece, serving, ...): assume the
  // stated amount is already in the food's own serving unit, scaled by baseAmount.
  return quantity.amount / food.baseAmount;
}

function findFoodMatch(cleanedLower: string): FoodTableEntry | null {
  for (const { keyword, entry } of FOOD_TABLE_BY_SPECIFICITY) {
    if (cleanedLower.includes(keyword)) return entry;
  }
  return null;
}

function titleCase(text: string): string {
  return text.replace(/\b\w/g, (char) => char.toUpperCase());
}

// "I had the same chicken meal I had yesterday" — references a specific entry from
// yesterday's log by name, without it needing to be a formally saved meal.
const YESTERDAY_NAME_RE = /\bsame\s+(.+?)\s+(?:(?:that|which)\s+)?(?:i\s+)?(?:had|ate|made|got|from)?\s*yesterday\b/i;
const YESTERDAY_STOPWORDS = new Set(['meal', 'thing', 'food', 'the', 'a', 'an', 'i', 'had']);

function tokenize(text: string): Set<string> {
  return new Set(text.toLowerCase().split(/\W+/).filter((word) => word && !YESTERDAY_STOPWORDS.has(word)));
}

function extractYesterdayReferenceName(segment: string): string | null {
  const match = segment.match(YESTERDAY_NAME_RE);
  if (!match) return null;
  const name = match[1]
    .replace(/^(the|my|that|a|an)\s+/i, '')
    .replace(/\b(i|had|ate|meal|thing|food)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return name.length > 0 ? name : null;
}

function findYesterdayMatch(name: string, yesterdayFood: FoodEntry[]): FoodEntry | null {
  const nameTokens = tokenize(name);
  if (nameTokens.size === 0) return null;
  for (let i = yesterdayFood.length - 1; i >= 0; i--) {
    const entryTokens = tokenize(yesterdayFood[i].food_name);
    const overlap = [...nameTokens].filter((token) => entryTokens.has(token));
    if (overlap.length > 0) return yesterdayFood[i]; // most recent match wins
  }
  return null;
}

function buildEntryFromYesterday(source: FoodEntry, rawTranscript: string): ParsedFoodEntry {
  return {
    raw_transcript: rawTranscript,
    meal_type: inferMealType(),
    food_name: source.food_name,
    quantity_label: source.quantity_label,
    calories: source.calories,
    protein_g: source.protein_g,
    carbs_g: source.carbs_g,
    fat_g: source.fat_g,
    fiber_g: source.fiber_g,
    sugar_g: source.sugar_g,
    sodium_mg: source.sodium_mg,
    saturated_fat_g: source.saturated_fat_g,
    vitamin_c_mg: source.vitamin_c_mg,
    vitamin_d_mcg: source.vitamin_d_mcg,
    calcium_mg: source.calcium_mg,
    iron_mg: source.iron_mg,
    potassium_mg: source.potassium_mg,
    confidence: 'high',
    needs_recipe: false,
  };
}

// Personal saved-meal names take priority over a coincidental generic FOOD_TABLE
// keyword match — they're intentional and specific, unlike a bare ingredient mention.
function findSavedMealMatch(cleanedLower: string, savedMeals: SavedMeal[]): SavedMeal | null {
  const candidates = savedMeals
    .flatMap((meal) => meal.aliases.map((alias) => ({ alias, meal })))
    .sort((a, b) => b.alias.length - a.alias.length);
  for (const { alias, meal } of candidates) {
    if (alias && cleanedLower.includes(alias)) return meal;
  }
  return null;
}

function buildEntryFromSavedMeal(meal: SavedMeal, rawTranscript: string): ParsedFoodEntry {
  return {
    raw_transcript: rawTranscript,
    meal_type: inferMealType(),
    food_name: meal.name,
    quantity_label: null, // a saved meal is the one case that skips restating quantity
    ...meal.totals,
    confidence: 'high',
    needs_recipe: false,
  };
}

function computeUsdaMultiplier(quantity: ExtractedQuantity, match: UsdaFoodMatch, cleanedLower: string): number {
  if (quantity.amount === null || quantity.unit === null) return 1;

  if ((quantity.unit === 'oz' || quantity.unit.startsWith('ounce')) && match.gramsPerServing) {
    return (quantity.amount * GRAMS_PER_OZ) / match.gramsPerServing;
  }
  if ((quantity.unit === 'g' || quantity.unit.startsWith('gram')) && match.gramsPerServing) {
    return quantity.amount / match.gramsPerServing;
  }

  // Count-based quantity ("2 eggs"): a Branded match's gramsPerServing already IS
  // "1 unit" (a real label serving, e.g. "1 EGG" = 44g), so the count multiplies
  // directly. A generic 100g-baseline match (Foundation/SR Legacy) has no such
  // per-unit reference, so convert the count through a real-world typical weight
  // for that food first, then scale against the 100g baseline.
  if (match.gramsPerServingIsGeneric100g && match.gramsPerServing) {
    for (const [word, grams] of Object.entries(SELF_NAMING_GRAMS)) {
      if (cleanedLower.includes(word)) {
        return (quantity.amount * grams) / match.gramsPerServing;
      }
    }
    // No reliable per-unit weight for this food and no stated weight either —
    // best effort is to treat the 100g reference as roughly "1 serving" rather
    // than guessing a multiplier that could be wildly wrong in either direction.
    return 1;
  }

  return quantity.amount;
}

function buildEntryFromUsda(
  match: UsdaFoodMatch,
  quantity: ExtractedQuantity,
  cleaned: string,
  rawTranscript: string,
): ParsedFoodEntryResult {
  const multiplier = computeUsdaMultiplier(quantity, match, cleaned.toLowerCase());
  const p = match.perServing;
  return {
    raw_transcript: rawTranscript,
    meal_type: inferMealType(),
    // Show what the user actually typed, not USDA's often-all-caps/brand-specific
    // description — brandOwner is surfaced separately via sourceBrand.
    food_name: titleCase(cleaned) || titleCase(match.description),
    quantity_label: quantity.quantity_label,
    calories: Math.round(p.calories * multiplier),
    protein_g: Math.round(p.protein_g * multiplier * 10) / 10,
    carbs_g: Math.round(p.carbs_g * multiplier * 10) / 10,
    fat_g: Math.round(p.fat_g * multiplier * 10) / 10,
    fiber_g: Math.round(p.fiber_g * multiplier * 10) / 10,
    sugar_g: Math.round(p.sugar_g * multiplier * 10) / 10,
    sodium_mg: Math.round(p.sodium_mg * multiplier),
    saturated_fat_g: Math.round(p.saturated_fat_g * multiplier * 10) / 10,
    vitamin_c_mg: Math.round(p.vitamin_c_mg * multiplier * 10) / 10,
    vitamin_d_mcg: Math.round(p.vitamin_d_mcg * multiplier * 10) / 10,
    calcium_mg: Math.round(p.calcium_mg * multiplier),
    iron_mg: Math.round(p.iron_mg * multiplier * 10) / 10,
    potassium_mg: Math.round(p.potassium_mg * multiplier),
    confidence: 'high',
    needs_recipe: false,
    sourceBrand: match.brandOwner ?? undefined,
  };
}

async function extractFields(segment: string, rawTranscript: string, context: ParseContext): Promise<ParsedFoodEntryResult> {
  const { remainder, quantity } = extractQuantity(segment);
  const cleaned = stripFillerWords(remainder);
  const cleanedLower = cleaned.toLowerCase();
  const meal_type = inferMealType();

  if (YESTERDAY_NAME_RE.test(segment)) {
    const refName = extractYesterdayReferenceName(segment);
    const yesterdayMatch = refName ? findYesterdayMatch(refName, context.yesterdayFood) : null;
    if (yesterdayMatch) return buildEntryFromYesterday(yesterdayMatch, rawTranscript);
    // No match found for the referenced name — fall through and parse the segment
    // normally, as if the "same ... yesterday" phrase weren't there.
  }

  const savedMeal = findSavedMealMatch(cleanedLower, context.savedMeals);
  if (savedMeal) return buildEntryFromSavedMeal(savedMeal, rawTranscript);

  // Live food-database lookup, ahead of the local FOOD_TABLE — most accurate/current
  // data first, with the offline-friendly local table as the fallback below when this
  // returns null (no key configured, no match, or any network failure).
  if (cleanedLower.length > 0) {
    const usdaMatch = await searchUsdaFood(cleanedLower);
    if (usdaMatch) return buildEntryFromUsda(usdaMatch, quantity, cleaned, rawTranscript);
  }

  const match = findFoodMatch(cleanedLower);

  if (match) {
    const multiplier = computeMultiplier(quantity, match);
    return {
      raw_transcript: rawTranscript,
      meal_type,
      food_name: titleCase(cleaned || match.keywords[0]),
      quantity_label: quantity.quantity_label,
      calories: Math.round(match.calories * multiplier),
      protein_g: Math.round(match.protein_g * multiplier * 10) / 10,
      carbs_g: Math.round(match.carbs_g * multiplier * 10) / 10,
      fat_g: Math.round(match.fat_g * multiplier * 10) / 10,
      fiber_g: 0,
      sugar_g: 0,
      sodium_mg: 0,
      saturated_fat_g: 0,
      vitamin_c_mg: 0,
      vitamin_d_mcg: 0,
      calcium_mg: 0,
      iron_mg: 0,
      potassium_mg: 0,
      confidence: 'high',
      needs_recipe: false,
    };
  }

  // Unmatched personal/named meal reference: no guess, flag for the user to fill in
  // (per spec — this triggers a recipe request rather than a placeholder).
  return {
    raw_transcript: rawTranscript,
    meal_type,
    food_name: titleCase(cleaned) || 'Unknown item',
    quantity_label: quantity.quantity_label,
    calories: 0,
    protein_g: 0,
    carbs_g: 0,
    fat_g: 0,
    fiber_g: 0,
    sugar_g: 0,
    sodium_mg: 0,
    saturated_fat_g: 0,
    vitamin_c_mg: 0,
    vitamin_d_mcg: 0,
    calcium_mg: 0,
    iron_mg: 0,
    potassium_mg: 0,
    confidence: 'low',
    needs_recipe: true,
  };
}

/**
 * The single swap boundary for this app's parsing step. Everything else (chat UI,
 * confirm cards, storage) is written against this function's return shape, so a real
 * LLM-backed implementation can replace the body later without touching callers.
 */
export async function parseLogText(raw: string, context: ParseContext = DEFAULT_CONTEXT): Promise<ParsedFoodEntryResult[]> {
  const segments = segmentText(raw)
    .filter((segment) => !isNonFoodSegment(segment))
    // A segment that's nothing but filler words (e.g. a stray leading "I" left over
    // from splitting before a verb boundary, as in "I had...") isn't a food mention
    // at all — drop it here rather than letting it fall through to "Unknown item".
    .filter((segment) => stripFillerWords(segment).length > 0);

  // Resolve all segments concurrently — a message can name multiple foods, each
  // needing its own network lookup, so this keeps total latency down to the slowest
  // single lookup rather than the sum of all of them.
  return Promise.all(segments.map((segment) => extractFields(segment, raw, context)));
}

function parseQuantityLabel(label: string | null): ExtractedQuantity {
  if (!label) return { quantity_label: null, amount: null, unit: null };

  const numberMatch = label.match(QUANTITY_PATTERN);
  if (numberMatch) {
    return { quantity_label: label, amount: parseFloat(numberMatch[1]), unit: numberMatch[2].toLowerCase() };
  }
  if (/serving/i.test(label)) {
    const countMatch = label.match(/\d+(?:\.\d+)?/);
    return { quantity_label: label, amount: countMatch ? parseFloat(countMatch[0]) : 1, unit: 'serving' };
  }
  // A bare number (e.g. the user edits "3" down to "4") is a generic count, same
  // treatment as a word-number like "three" — scales against the food's baseAmount.
  const bareNumberMatch = label.match(/^\s*(\d+(?:\.\d+)?)\s*$/);
  if (bareNumberMatch) {
    return { quantity_label: label, amount: parseFloat(bareNumberMatch[1]), unit: 'count' };
  }
  const wordNumberMatch = label.match(WORD_NUMBER_PATTERN);
  if (wordNumberMatch) {
    return { quantity_label: label, amount: WORD_NUMBERS[wordNumberMatch[1].toLowerCase()], unit: 'count' };
  }
  return { quantity_label: label, amount: null, unit: null };
}

/**
 * Answers a pending recipe request: the user just listed the ingredients (and
 * quantities) making up a personal meal we didn't recognize by name. Segments the
 * ingredient list the same way a normal log message is segmented, sums whatever
 * macros can be resolved from FOOD_TABLE across all ingredients, and returns ONE
 * combined entry under the meal's original name — never a per-ingredient card.
 * Ingredients that don't match anything simply contribute 0 (still editable after).
 */
export function resolveRecipeFromIngredients(rawIngredients: string, mealName: string): ParsedFoodEntry {
  const segments = segmentText(rawIngredients).filter((segment) => !isNonFoodSegment(segment));

  let calories = 0;
  let protein_g = 0;
  let carbs_g = 0;
  let fat_g = 0;

  for (const segment of segments) {
    const { remainder, quantity } = extractQuantity(segment);
    const cleanedLower = stripFillerWords(remainder).toLowerCase();
    const match = findFoodMatch(cleanedLower);
    if (!match) continue;
    const multiplier = computeMultiplier(quantity, match);
    calories += match.calories * multiplier;
    protein_g += match.protein_g * multiplier;
    carbs_g += match.carbs_g * multiplier;
    fat_g += match.fat_g * multiplier;
  }

  return {
    raw_transcript: rawIngredients,
    meal_type: inferMealType(),
    food_name: mealName,
    quantity_label: null,
    calories: Math.round(calories),
    protein_g: Math.round(protein_g * 10) / 10,
    carbs_g: Math.round(carbs_g * 10) / 10,
    fat_g: Math.round(fat_g * 10) / 10,
    fiber_g: 0,
    sugar_g: 0,
    sodium_mg: 0,
    saturated_fat_g: 0,
    vitamin_c_mg: 0,
    vitamin_d_mcg: 0,
    calcium_mg: 0,
    iron_mg: 0,
    potassium_mg: 0,
    confidence: 'high',
    needs_recipe: false,
  };
}

/**
 * Re-derives macros for a recognized food when the user edits its name or quantity
 * on a confirm card. Returns null for unrecognized foods — those have no known
 * per-serving baseline to scale from, so their macro fields stay manually editable.
 */
export function estimateMacrosForQuantity(
  foodName: string,
  quantityLabel: string | null,
): { calories: number; protein_g: number; carbs_g: number; fat_g: number } | null {
  const match = findFoodMatch(foodName.toLowerCase());
  if (!match) return null;

  const multiplier = computeMultiplier(parseQuantityLabel(quantityLabel), match);
  return {
    calories: Math.round(match.calories * multiplier),
    protein_g: Math.round(match.protein_g * multiplier * 10) / 10,
    carbs_g: Math.round(match.carbs_g * multiplier * 10) / 10,
    fat_g: Math.round(match.fat_g * multiplier * 10) / 10,
  };
}
