import { cacheUsdaLookup, getCachedUsdaLookup } from '@/lib/storage';

export interface UsdaFoodMatch {
  fdcId: number;
  description: string;
  brandOwner: string | null;
  // null when we have no reliable weight reference at all — caller falls back to
  // treating this as "1 serving."
  gramsPerServing: number | null;
  // True when gramsPerServing is an assumed 100g (Foundation/SR Legacy convention,
  // no native serving size in the data) rather than a real per-label/per-unit
  // weight (Branded's servingSize) — callers need this to scale count-based
  // quantities ("2 eggs") correctly, since "2 counts" isn't "2 x 100g."
  gramsPerServingIsGeneric100g: boolean;
  // Values exactly as USDA returned them — for the food's own serving size, NOT yet
  // scaled to whatever quantity the user actually stated.
  perServing: {
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
    sugar_g: number;
    sodium_mg: number;
    saturated_fat_g: number;
    vitamin_c_mg: number;
    vitamin_d_mcg: number;
    calcium_mg: number;
    iron_mg: number;
    potassium_mg: number;
  };
}

// Confirmed against the live API (not just docs) by querying the search endpoint
// directly for "sardines in water" — these IDs are what USDA's own response used.
const NUTRIENT_IDS = {
  calories: 1008,
  protein_g: 1003,
  carbs_g: 1005,
  fat_g: 1004,
  fiber_g: 1079,
  sugar_g: 2000,
  sodium_mg: 1093,
  saturated_fat_g: 1258,
  vitamin_c_mg: 1162,
  vitamin_d_mcg: 1114,
  calcium_mg: 1087,
  iron_mg: 1089,
  potassium_mg: 1092,
} as const;

interface UsdaFoodNutrient {
  nutrientId: number;
  value: number;
}

interface UsdaSearchFood {
  fdcId: number;
  description: string;
  dataType?: string;
  brandOwner?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  score?: number;
  foodNutrients?: UsdaFoodNutrient[];
}

/**
 * Looks up a food by free-text query against USDA FoodData Central. Returns null on
 * no match, missing API key, or any network failure — callers always have a local
 * fallback (FOOD_TABLE) and must never let this throw into the chat send flow.
 */
export async function searchUsdaFood(query: string): Promise<UsdaFoodMatch | null> {
  const cached = await getCachedUsdaLookup(query);
  if (cached !== undefined) return cached;

  const apiKey = process.env.EXPO_PUBLIC_USDA_FDC_API_KEY;
  if (!apiKey) return null;

  try {
    // pageSize needs real headroom, not just enough for "the best match": generic
    // reference entries (Foundation/SR Legacy) can rank well below a pile of
    // identically-scored Branded duplicates (e.g. a dozen different egg brands all
    // literally named "EGGS" tie at the top, pushing the one genuine "Eggs, Grade A"
    // reference entry down to ~15th place) — too small a window and the generic
    // entry never even reaches the candidate pool for the preference logic below.
    const url =
      `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${apiKey}` +
      `&query=${encodeURIComponent(query)}&dataType=Branded,Foundation,SR%20Legacy&pageSize=25`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    let response: Response;
    try {
      response = await fetch(url, { signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      await cacheUsdaLookup(query, null);
      return null;
    }

    const data = (await response.json()) as { foods?: UsdaSearchFood[] };
    const foods = data.foods ?? [];
    if (foods.length === 0) {
      await cacheUsdaLookup(query, null);
      return null;
    }

    // Prefer generic reference data (Foundation/SR Legacy) over Branded when both are
    // present: branded product *names* can coincidentally collide with a plain food
    // word (e.g. a Mars candy literally named "EGGS" scored identically to real
    // Safeway/Kirkland eggs for the query "eggs") in a way generic entries don't.
    // Branded is still used as-is for genuinely packaged items with no generic
    // equivalent (e.g. "sardines in water, no salt added").
    const genericFoods = foods.filter((f) => f.dataType === 'Foundation' || f.dataType === 'SR Legacy');
    const candidates = genericFoods.length > 0 ? genericFoods : foods;

    // Among tied top scorers, deprioritize entries describing a specific COMPONENT
    // rather than the plain/default food — e.g. "egg white"/"egg yolk" tie exactly
    // with "egg whole" for the query "eggs," and picking arbitrarily would silently
    // give egg-white-only macros for a plain "eggs" mention.
    const maxScore = Math.max(...candidates.map((f) => f.score ?? 0));
    const topTied = candidates.filter((f) => (f.score ?? 0) === maxScore);
    const SPECIFIC_VARIANT_WORDS = ['white', 'yolk', 'substitute', 'powder', 'dried', 'bread', 'bagel', 'cracker', 'matzo', 'toasted'];
    const plainTied = topTied.filter((f) => !SPECIFIC_VARIANT_WORDS.some((w) => f.description.toLowerCase().includes(w)));
    const best = (plainTied.length > 0 ? plainTied : topTied)[0];

    const nutrientById = new Map<number, number>((best.foodNutrients ?? []).map((n) => [n.nutrientId, n.value]));
    const get = (id: number) => nutrientById.get(id) ?? 0;

    // Branded reliably reports a real per-label serving weight; Foundation/SR Legacy
    // has no serving-size field at all and reports per 100g by USDA convention — so
    // absent a real serving size, assume 100g rather than leaving this unscalable.
    const hasRealServingSize = best.servingSizeUnit?.toLowerCase() === 'g' && !!best.servingSize;
    const gramsPerServing = hasRealServingSize ? (best.servingSize as number) : 100;

    const match: UsdaFoodMatch = {
      fdcId: best.fdcId,
      description: best.description,
      brandOwner: best.brandOwner ?? null,
      gramsPerServing,
      gramsPerServingIsGeneric100g: !hasRealServingSize,
      perServing: {
        calories: get(NUTRIENT_IDS.calories),
        protein_g: get(NUTRIENT_IDS.protein_g),
        carbs_g: get(NUTRIENT_IDS.carbs_g),
        fat_g: get(NUTRIENT_IDS.fat_g),
        fiber_g: get(NUTRIENT_IDS.fiber_g),
        sugar_g: get(NUTRIENT_IDS.sugar_g),
        sodium_mg: get(NUTRIENT_IDS.sodium_mg),
        saturated_fat_g: get(NUTRIENT_IDS.saturated_fat_g),
        vitamin_c_mg: get(NUTRIENT_IDS.vitamin_c_mg),
        vitamin_d_mcg: get(NUTRIENT_IDS.vitamin_d_mcg),
        calcium_mg: get(NUTRIENT_IDS.calcium_mg),
        iron_mg: get(NUTRIENT_IDS.iron_mg),
        potassium_mg: get(NUTRIENT_IDS.potassium_mg),
      },
    };

    await cacheUsdaLookup(query, match);
    return match;
  } catch {
    return null;
  }
}
