import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EntryListItem } from '@/components/home/entry-list-item';
import { MacroSummary } from '@/components/home/macro-summary';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { dayKey, formatDisplayDate } from '@/lib/date';
import { getDayLog } from '@/lib/storage';
import type { FoodEntry } from '@/types';

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [entries, setEntries] = useState<FoodEntry[]>([]);
  const [currentDayKey, setCurrentDayKey] = useState(dayKey());

  function loadToday() {
    const key = dayKey();
    setCurrentDayKey(key);
    getDayLog(key).then((log) => setEntries(log.food));
  }

  useFocusEffect(
    useCallback(() => {
      loadToday();
    }, []),
  );

  useEffect(() => {
    // If this screen is left open across midnight, refresh on its own rather than
    // waiting for the next tab focus — a new day should show up clean immediately.
    const interval = setInterval(() => {
      if (dayKey() !== currentDayKey) loadToday();
    }, 30000);
    return () => clearInterval(interval);
  }, [currentDayKey]);

  const rawTotals = entries.reduce(
    (acc, entry) => ({
      calories: acc.calories + entry.calories,
      protein_g: acc.protein_g + entry.protein_g,
      carbs_g: acc.carbs_g + entry.carbs_g,
      fat_g: acc.fat_g + entry.fat_g,
    }),
    { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
  );
  const round1 = (n: number) => Math.round(n * 10) / 10;
  const totals = {
    calories: Math.round(rawTotals.calories),
    protein_g: round1(rawTotals.protein_g),
    carbs_g: round1(rawTotals.carbs_g),
    fat_g: round1(rawTotals.fat_g),
  };

  return (
    <ThemedView style={styles.flex}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + Spacing.three, paddingBottom: insets.bottom + BottomTabInset + Spacing.three },
        ]}>
        <ThemedText type="subtitle" style={styles.title}>
          Today
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.dateText}>
          {formatDisplayDate()}
        </ThemedText>

        <MacroSummary {...totals} />

        <ThemedText type="smallBold" style={styles.sectionTitle}>
          Entries
        </ThemedText>

        {entries.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            No entries yet today — head to the Log tab to add one.
          </ThemedText>
        ) : (
          <ThemedView style={styles.entryList}>
            {entries.map((entry) => (
              <EntryListItem key={entry.id} entry={entry} />
            ))}
          </ThemedView>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
  },
  title: {
    marginBottom: Spacing.one,
  },
  dateText: {
    marginTop: -Spacing.two,
  },
  sectionTitle: {
    marginTop: Spacing.two,
  },
  entryList: {
    gap: Spacing.two,
  },
});
