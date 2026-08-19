import type { ParsedFoodEntry } from '@/types';

function buildClarificationText(ambiguous: ParsedFoodEntry[]): string {
  if (ambiguous.length === 1) {
    return `Can you tell me more about "${ambiguous[0].food_name.trim()}" — like a quantity, brand, or what's in it?`;
  }
  const names = ambiguous.map((entry) => `"${entry.food_name.trim()}"`).join(' and ');
  return `A couple of these need more detail: ${names} — can you add quantities or ingredients?`;
}

type MacroProfile = 'protein-forward' | 'carb-forward' | 'fat-forward' | 'balanced';

function classifyMacroProfile(entries: ParsedFoodEntry[]): { profile: MacroProfile; proteinG: number; carbsG: number; fatG: number } {
  const proteinG = entries.reduce((sum, entry) => sum + entry.protein_g, 0);
  const carbsG = entries.reduce((sum, entry) => sum + entry.carbs_g, 0);
  const fatG = entries.reduce((sum, entry) => sum + entry.fat_g, 0);

  const proteinKcal = proteinG * 4;
  const carbsKcal = carbsG * 4;
  const fatKcal = fatG * 9;
  const total = proteinKcal + carbsKcal + fatKcal;

  if (total === 0) return { profile: 'balanced', proteinG, carbsG, fatG };

  const shares: { profile: MacroProfile; pct: number }[] = [
    { profile: 'protein-forward' as MacroProfile, pct: proteinKcal / total },
    { profile: 'carb-forward' as MacroProfile, pct: carbsKcal / total },
    { profile: 'fat-forward' as MacroProfile, pct: fatKcal / total },
  ].sort((a, b) => b.pct - a.pct);

  const THRESHOLD = 0.4;
  const MARGIN = 0.05;
  const profile: MacroProfile =
    shares[0].pct >= THRESHOLD && shares[0].pct - shares[1].pct >= MARGIN ? shares[0].profile : 'balanced';

  return { profile, proteinG, carbsG, fatG };
}

function buildInsightText(entries: ParsedFoodEntry[]): string {
  const { profile, proteinG, carbsG, fatG } = classifyMacroProfile(entries);
  const p = Math.round(proteinG);
  const c = Math.round(carbsG);
  const f = Math.round(fatG);

  switch (profile) {
    case 'protein-forward':
      return `Nice — that's a protein-forward one: ${p}g protein vs ${c}g carbs and ${f}g fat.`;
    case 'carb-forward':
      return `That one leans carb-forward: ${c}g carbs against ${p}g protein and ${f}g fat.`;
    case 'fat-forward':
      return `That's fat-forward: ${f}g fat compared to ${p}g protein and ${c}g carbs.`;
    default:
      return `Logged — a fairly balanced mix: ${p}g protein, ${c}g carbs, ${f}g fat.`;
  }
}

/**
 * Generates the assistant's reply text for a just-parsed message. Prioritizes asking
 * for clarification on anything ambiguous over offering an insight — an actionable
 * question is more useful than commentary on an incomplete log.
 */
export function generateReplyText(entries: ParsedFoodEntry[]): string {
  if (entries.length === 0) {
    return "I didn't catch any food in that — try rephrasing?";
  }

  const ambiguous = entries.filter((entry) => entry.needs_recipe);
  if (ambiguous.length > 0) {
    return buildClarificationText(ambiguous);
  }

  return buildInsightText(entries);
}
