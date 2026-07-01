import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ChatMessage, DayLog, FoodEntry, SavedMeal, SavedMealTotals } from '@/types';

const DAY_LOG_PREFIX = 'daybook:daylog:';
const CHAT_PREFIX = 'daybook:chat:';
const SAVED_MEALS_KEY = 'daybook:savedmeals';

const EMPTY_DAY_LOG: DayLog = { food: [], supplements: [], exercise: [], weight: null, steps: 0 };

export async function getDayLog(dateKey: string): Promise<DayLog> {
  const raw = await AsyncStorage.getItem(DAY_LOG_PREFIX + dateKey);
  if (!raw) return { ...EMPTY_DAY_LOG, food: [] };
  return JSON.parse(raw) as DayLog;
}

export async function saveDayLog(dateKey: string, log: DayLog): Promise<void> {
  await AsyncStorage.setItem(DAY_LOG_PREFIX + dateKey, JSON.stringify(log));
}

export async function appendFoodEntries(dateKey: string, entries: FoodEntry[]): Promise<DayLog> {
  const log = await getDayLog(dateKey);
  log.food = [...log.food, ...entries].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  await saveDayLog(dateKey, log);
  return log;
}

export async function getChatHistory(dateKey: string): Promise<ChatMessage[]> {
  const raw = await AsyncStorage.getItem(CHAT_PREFIX + dateKey);
  if (!raw) return [];
  return JSON.parse(raw) as ChatMessage[];
}

export async function saveChatHistory(dateKey: string, messages: ChatMessage[]): Promise<void> {
  await AsyncStorage.setItem(CHAT_PREFIX + dateKey, JSON.stringify(messages));
}

export async function getSavedMeals(): Promise<SavedMeal[]> {
  const raw = await AsyncStorage.getItem(SAVED_MEALS_KEY);
  return raw ? (JSON.parse(raw) as SavedMeal[]) : [];
}

export async function saveSavedMeals(meals: SavedMeal[]): Promise<void> {
  await AsyncStorage.setItem(SAVED_MEALS_KEY, JSON.stringify(meals));
}

export async function upsertSavedMealByName(name: string, totals: SavedMealTotals): Promise<SavedMeal> {
  const meals = await getSavedMeals();
  const key = name.trim().toLowerCase();
  const now = new Date().toISOString();
  const idx = meals.findIndex((m) => m.name.trim().toLowerCase() === key);

  if (idx >= 0) {
    const updated: SavedMeal = {
      ...meals[idx],
      totals,
      updated_at: now,
      aliases: Array.from(new Set([...meals[idx].aliases, key])),
    };
    meals[idx] = updated;
    await saveSavedMeals(meals);
    return updated;
  }

  const created: SavedMeal = {
    id: `meal_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: name.trim(),
    aliases: [key],
    totals,
    created_at: now,
    updated_at: now,
  };
  await saveSavedMeals([...meals, created]);
  return created;
}

export async function updateSavedMeal(
  id: string,
  patch: Partial<Pick<SavedMeal, 'name' | 'totals' | 'aliases'>>,
): Promise<void> {
  const meals = await getSavedMeals();
  const idx = meals.findIndex((m) => m.id === id);
  if (idx === -1) return;
  meals[idx] = { ...meals[idx], ...patch, updated_at: new Date().toISOString() };
  await saveSavedMeals(meals);
}

export async function deleteSavedMeal(id: string): Promise<void> {
  const meals = await getSavedMeals();
  await saveSavedMeals(meals.filter((m) => m.id !== id));
}
