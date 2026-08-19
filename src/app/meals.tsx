import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SavedMealItem } from '@/components/meals/saved-meal-item';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { deleteSavedMeal, getSavedMeals, updateSavedMeal } from '@/lib/storage';
import type { SavedMeal } from '@/types';

export default function MealsScreen() {
  const insets = useSafeAreaInsets();
  const [meals, setMeals] = useState<SavedMeal[]>([]);

  function load() {
    getSavedMeals().then((list) => {
      setMeals([...list].sort((a, b) => a.name.localeCompare(b.name)));
    });
  }

  useFocusEffect(
    useCallback(() => {
      load();
    }, []),
  );

  async function handleSave(id: string, name: string, calories: number, protein_g: number, carbs_g: number, fat_g: number) {
    const meal = meals.find((m) => m.id === id);
    if (!meal) return;
    await updateSavedMeal(id, { name, totals: { ...meal.totals, calories, protein_g, carbs_g, fat_g } });
    load();
  }

  async function handleDelete(id: string) {
    await deleteSavedMeal(id);
    load();
  }

  return (
    <ThemedView style={styles.flex}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + Spacing.three, paddingBottom: insets.bottom + BottomTabInset + Spacing.three },
        ]}>
        <ThemedText type="subtitle" style={styles.title}>
          Meals
        </ThemedText>

        {meals.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            No saved meals yet — meals you name while logging will show up here.
          </ThemedText>
        ) : (
          <ThemedView style={styles.list}>
            {meals.map((meal) => (
              <SavedMealItem key={meal.id} meal={meal} onSave={handleSave} onDelete={handleDelete} />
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
  list: {
    gap: Spacing.two,
  },
});
