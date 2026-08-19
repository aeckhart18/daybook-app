import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { estimateMacrosForQuantity } from '@/lib/parser';
import type { ChatEntry, ParsedFoodEntry } from '@/types';

interface FoodConfirmCardProps {
  entry: ChatEntry;
  onConfirm: (finalEntry: ParsedFoodEntry, saveAsMealName: string | null) => void;
  onDismiss: () => void;
}

export function FoodConfirmCard({ entry, onConfirm, onDismiss }: FoodConfirmCardProps) {
  const theme = useTheme();
  const [foodName, setFoodName] = useState(entry.food_name);
  const [quantityLabel, setQuantityLabel] = useState(entry.quantity_label ?? '');
  const [calories, setCalories] = useState(String(entry.calories));
  const [proteinG, setProteinG] = useState(String(entry.protein_g));
  const [carbsG, setCarbsG] = useState(String(entry.carbs_g));
  const [fatG, setFatG] = useState(String(entry.fat_g));
  const [saveAsMeal, setSaveAsMeal] = useState(true);
  const [mealName, setMealName] = useState(entry.food_name);

  const needsAttention = entry.confidence === 'low' || entry.needs_recipe;

  // Recognized foods have a known per-serving baseline, so editing either field
  // re-derives the macros from it. Unmatched foods (needs_recipe) have no baseline
  // to scale from, so their macro fields stay exactly as manually typed.
  function applyEstimate(nextFoodName: string, nextQuantityLabel: string) {
    const estimate = estimateMacrosForQuantity(nextFoodName, nextQuantityLabel || null);
    if (!estimate) return;
    setCalories(String(estimate.calories));
    setProteinG(String(estimate.protein_g));
    setCarbsG(String(estimate.carbs_g));
    setFatG(String(estimate.fat_g));
  }

  function handleFoodNameChange(text: string) {
    setFoodName(text);
    applyEstimate(text, quantityLabel);
  }

  function handleQuantityChange(text: string) {
    setQuantityLabel(text);
    applyEstimate(foodName, text);
  }

  if (entry.confirmed) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <View style={styles.headerRow}>
          <ThemedText type="smallBold">✓ {entry.food_name}</ThemedText>
          {entry.quantity_label ? (
            <ThemedText type="small" themeColor="textSecondary">
              {entry.quantity_label}
            </ThemedText>
          ) : null}
        </View>
        {entry.sourceBrand ? (
          <ThemedText type="small" themeColor="textSecondary">
            {entry.sourceBrand}
          </ThemedText>
        ) : null}
        <ThemedText type="small" themeColor="textSecondary">
          {entry.calories} kcal · P {entry.protein_g}g · C {entry.carbs_g}g · F {entry.fat_g}g
        </ThemedText>
      </ThemedView>
    );
  }

  const showSaveAsMealPrompt = entry.needs_recipe || entry.offerSaveAsMeal === true;

  function handleConfirm() {
    const trimmedMealName = mealName.trim();
    const saveAsMealName = showSaveAsMealPrompt && saveAsMeal && trimmedMealName ? trimmedMealName : null;
    onConfirm(
      {
        ...entry,
        food_name: foodName.trim() || 'Unknown item',
        quantity_label: quantityLabel.trim() || null,
        calories: Number(calories) || 0,
        protein_g: Number(proteinG) || 0,
        carbs_g: Number(carbsG) || 0,
        fat_g: Number(fatG) || 0,
      },
      saveAsMealName,
    );
  }

  return (
    <ThemedView
      type="backgroundElement"
      style={[styles.card, needsAttention && { borderColor: theme.textSecondary, borderWidth: 1 }]}>
      {needsAttention ? (
        <ThemedText type="small" themeColor="textSecondary">
          {entry.needs_recipe ? "Didn't recognize this — fill in the details:" : 'Low confidence — please check:'}
        </ThemedText>
      ) : null}

      {entry.sourceBrand ? (
        <ThemedText type="small" themeColor="textSecondary">
          {entry.sourceBrand}
        </ThemedText>
      ) : null}

      <View style={styles.fieldRow}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
          Food
        </ThemedText>
        <TextInput
          value={foodName}
          onChangeText={handleFoodNameChange}
          style={[styles.input, { color: theme.text }]}
          placeholder="food name"
          placeholderTextColor={theme.textSecondary}
        />
      </View>

      <View style={styles.fieldRow}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
          Qty
        </ThemedText>
        <TextInput
          value={quantityLabel}
          onChangeText={handleQuantityChange}
          style={[styles.input, { color: theme.text }]}
          placeholder="add quantity"
          placeholderTextColor={theme.textSecondary}
        />
      </View>

      <View style={styles.macroRow}>
        <View style={styles.macroField}>
          <ThemedText type="small" themeColor="textSecondary">
            kcal
          </ThemedText>
          <TextInput
            value={calories}
            onChangeText={setCalories}
            keyboardType="numeric"
            style={[styles.input, { color: theme.text }]}
          />
        </View>
        <View style={styles.macroField}>
          <ThemedText type="small" themeColor="textSecondary">
            protein g
          </ThemedText>
          <TextInput
            value={proteinG}
            onChangeText={setProteinG}
            keyboardType="numeric"
            style={[styles.input, { color: theme.text }]}
          />
        </View>
        <View style={styles.macroField}>
          <ThemedText type="small" themeColor="textSecondary">
            carbs g
          </ThemedText>
          <TextInput
            value={carbsG}
            onChangeText={setCarbsG}
            keyboardType="numeric"
            style={[styles.input, { color: theme.text }]}
          />
        </View>
        <View style={styles.macroField}>
          <ThemedText type="small" themeColor="textSecondary">
            fat g
          </ThemedText>
          <TextInput
            value={fatG}
            onChangeText={setFatG}
            keyboardType="numeric"
            style={[styles.input, { color: theme.text }]}
          />
        </View>
      </View>

      {showSaveAsMealPrompt ? (
        <View style={styles.saveMealRow}>
          <Pressable onPress={() => setSaveAsMeal((prev) => !prev)} style={styles.checkboxRow}>
            <ThemedText type="small">{saveAsMeal ? '☑' : '☐'}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Save as a meal named
            </ThemedText>
          </Pressable>
          <TextInput
            value={mealName}
            onChangeText={setMealName}
            editable={saveAsMeal}
            style={[styles.input, styles.mealNameInput, { color: theme.text, opacity: saveAsMeal ? 1 : 0.5 }]}
            placeholder="meal name"
            placeholderTextColor={theme.textSecondary}
          />
        </View>
      ) : null}

      <View style={styles.actionRow}>
        <Pressable onPress={handleConfirm} style={({ pressed }) => [styles.confirmButton, pressed && styles.pressed]}>
          <ThemedText type="smallBold">Confirm</ThemedText>
        </Pressable>
        <Pressable onPress={onDismiss} style={({ pressed }) => [styles.dismissButton, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textSecondary">
            Dismiss
          </ThemedText>
        </Pressable>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  label: {
    width: 40,
  },
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: Spacing.one,
  },
  macroRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  macroField: {
    flex: 1,
    gap: 2,
  },
  saveMealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  mealNameInput: {
    flex: 1,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  confirmButton: {
    alignSelf: 'flex-start',
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.four,
    backgroundColor: '#3c87f7',
  },
  dismissButton: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
  pressed: {
    opacity: 0.7,
  },
});
