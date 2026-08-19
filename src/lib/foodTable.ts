export interface FoodTableEntry {
  keywords: string[]; // match aliases; entry order doesn't matter, we sort by specificity at match time
  baseUnit: string; // display unit, e.g. "cup", "slice", "egg"
  baseAmount: number; // quantity of baseUnit this row's macros represent
  gramsPerServing: number; // grams that baseAmount-of-baseUnit weighs — the conversion
  // factor used whenever the user states a weight (oz/g) instead of baseUnit itself.
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export const FOOD_TABLE: FoodTableEntry[] = [
  { keywords: ['eggs', 'egg'], baseUnit: 'egg', baseAmount: 1, gramsPerServing: 50, calories: 78, protein_g: 6.3, carbs_g: 0.6, fat_g: 5.3 },
  { keywords: ['slice of toast', 'toast', 'bread'], baseUnit: 'slice', baseAmount: 1, gramsPerServing: 28, calories: 75, protein_g: 3, carbs_g: 13, fat_g: 1 },
  { keywords: ['black coffee', 'coffee'], baseUnit: 'cup', baseAmount: 1, gramsPerServing: 240, calories: 5, protein_g: 0.3, carbs_g: 0, fat_g: 0 },
  { keywords: ['banana'], baseUnit: 'banana', baseAmount: 1, gramsPerServing: 118, calories: 105, protein_g: 1.3, carbs_g: 27, fat_g: 0.4 },
  { keywords: ['apple'], baseUnit: 'apple', baseAmount: 1, gramsPerServing: 182, calories: 95, protein_g: 0.5, carbs_g: 25, fat_g: 0.3 },
  { keywords: ['ground beef'], baseUnit: '100g', baseAmount: 100, gramsPerServing: 100, calories: 176, protein_g: 20, carbs_g: 0, fat_g: 10 },
  { keywords: ['chicken breast', 'chicken'], baseUnit: '100g', baseAmount: 100, gramsPerServing: 100, calories: 165, protein_g: 31, carbs_g: 0, fat_g: 3.6 },
  { keywords: ['white rice', 'rice'], baseUnit: 'cup', baseAmount: 1, gramsPerServing: 158, calories: 205, protein_g: 4.3, carbs_g: 45, fat_g: 0.4 },
  { keywords: ['oatmeal', 'oats'], baseUnit: 'cup', baseAmount: 1, gramsPerServing: 234, calories: 158, protein_g: 6, carbs_g: 27, fat_g: 3.2 },
  { keywords: ['greek yogurt', 'yogurt'], baseUnit: 'cup', baseAmount: 1, gramsPerServing: 245, calories: 150, protein_g: 20, carbs_g: 9, fat_g: 4 },
  { keywords: ['whole milk', 'milk'], baseUnit: 'cup', baseAmount: 1, gramsPerServing: 244, calories: 149, protein_g: 8, carbs_g: 12, fat_g: 8 },
  { keywords: ['peanut butter'], baseUnit: 'tbsp', baseAmount: 1, gramsPerServing: 16, calories: 94, protein_g: 4, carbs_g: 3, fat_g: 8 },
  { keywords: ['almonds'], baseUnit: '1oz (23 nuts)', baseAmount: 28, gramsPerServing: 28, calories: 164, protein_g: 6, carbs_g: 6, fat_g: 14 },
  { keywords: ['salmon'], baseUnit: '100g', baseAmount: 100, gramsPerServing: 100, calories: 208, protein_g: 20, carbs_g: 0, fat_g: 13 },
  { keywords: ['side salad', 'salad'], baseUnit: 'serving', baseAmount: 1, gramsPerServing: 100, calories: 35, protein_g: 2, carbs_g: 7, fat_g: 0.2 },
  { keywords: ['slice of pizza', 'pizza'], baseUnit: 'slice', baseAmount: 1, gramsPerServing: 107, calories: 285, protein_g: 12, carbs_g: 36, fat_g: 10 },
  { keywords: ['protein shake', 'protein bar'], baseUnit: 'serving', baseAmount: 1, gramsPerServing: 60, calories: 200, protein_g: 20, carbs_g: 15, fat_g: 6 },
  { keywords: ['apple juice', 'orange juice', 'juice'], baseUnit: 'cup', baseAmount: 1, gramsPerServing: 246, calories: 110, protein_g: 0.5, carbs_g: 26, fat_g: 0.2 },
  { keywords: ['black beans', 'beans'], baseUnit: 'cup', baseAmount: 1, gramsPerServing: 172, calories: 227, protein_g: 15, carbs_g: 41, fat_g: 0.9 },
];

// Sorted once, longest keyword first, so "black coffee" beats "coffee" and
// "chicken breast" beats a bare "chicken" match.
export const FOOD_TABLE_BY_SPECIFICITY = FOOD_TABLE.flatMap((entry) =>
  entry.keywords.map((keyword) => ({ keyword, entry })),
).sort((a, b) => b.keyword.length - a.keyword.length);
