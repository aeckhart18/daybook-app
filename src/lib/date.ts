import type { MealType } from '@/types';

/** Local-time YYYY-MM-DD (not UTC), so "today" matches the user's actual calendar day. */
export function dayKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Human-readable date for display, e.g. "Monday, July 1" — makes the current day unambiguous. */
export function formatDisplayDate(date: Date = new Date()): string {
  return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

/** Coarse meal-type stub from wall-clock time, since real classification is out of v1 scope. */
export function inferMealType(date: Date = new Date()): MealType {
  const hour = date.getHours();
  if (hour < 11) return 'breakfast';
  if (hour < 15) return 'lunch';
  if (hour < 20) return 'dinner';
  return 'snack';
}
