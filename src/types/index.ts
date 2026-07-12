export type Confidence = 'high' | 'low';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack' | null;

export interface FoodEntry {
  id: string;
  timestamp: string; // ISO string
  raw_transcript: string;
  meal_type: MealType;
  food_name: string;
  quantity_label: string | null;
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
  confidence: Confidence;
  needs_recipe: boolean;
}

export type ParsedFoodEntry = Omit<FoodEntry, 'id' | 'timestamp'>;

export interface DayLog {
  food: FoodEntry[];
  supplements: unknown[];
  exercise: unknown[];
  weight: null;
  steps: number;
}

export interface ChatEntry extends ParsedFoodEntry {
  confirmed: boolean;
  // UI-only hint (not part of the spec's Food Entry shape): show the "save as a
  // meal" prompt even though this entry already resolved (e.g. a personal recipe
  // combined from ingredients the user just listed).
  offerSaveAsMeal?: boolean;
  // UI-only hint: the brand/manufacturer for a food matched from USDA FoodData
  // Central's Branded Foods dataset, shown as secondary text under the food name.
  sourceBrand?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string; // ISO string — used to auto-expire old chat messages
  entries?: ChatEntry[];
}

export interface SavedMealTotals {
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
}

export interface SavedMeal {
  id: string;
  name: string;
  aliases: string[];
  totals: SavedMealTotals;
  created_at: string;
  updated_at: string;
}
