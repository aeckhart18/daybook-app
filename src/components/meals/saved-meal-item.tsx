import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { SavedMeal } from '@/types';

interface SavedMealItemProps {
  meal: SavedMeal;
  onSave: (id: string, name: string, calories: number, protein_g: number, carbs_g: number, fat_g: number) => void;
  onDelete: (id: string) => void;
}

export function SavedMealItem({ meal, onSave, onDelete }: SavedMealItemProps) {
  const theme = useTheme();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(meal.name);
  const [calories, setCalories] = useState(String(meal.totals.calories));
  const [proteinG, setProteinG] = useState(String(meal.totals.protein_g));
  const [carbsG, setCarbsG] = useState(String(meal.totals.carbs_g));
  const [fatG, setFatG] = useState(String(meal.totals.fat_g));

  function handleSave() {
    onSave(meal.id, name.trim() || meal.name, Number(calories) || 0, Number(proteinG) || 0, Number(carbsG) || 0, Number(fatG) || 0);
    setEditing(false);
  }

  function handleCancel() {
    setName(meal.name);
    setCalories(String(meal.totals.calories));
    setProteinG(String(meal.totals.protein_g));
    setCarbsG(String(meal.totals.carbs_g));
    setFatG(String(meal.totals.fat_g));
    setEditing(false);
  }

  function handleDelete() {
    Alert.alert('Delete meal', `Delete "${meal.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => onDelete(meal.id) },
    ]);
  }

  if (editing) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <TextInput
          value={name}
          onChangeText={setName}
          style={[styles.input, styles.nameInput, { color: theme.text }]}
          placeholder="meal name"
          placeholderTextColor={theme.textSecondary}
        />
        <View style={styles.macroRow}>
          <View style={styles.macroField}>
            <ThemedText type="small" themeColor="textSecondary">
              kcal
            </ThemedText>
            <TextInput value={calories} onChangeText={setCalories} keyboardType="numeric" style={[styles.input, { color: theme.text }]} />
          </View>
          <View style={styles.macroField}>
            <ThemedText type="small" themeColor="textSecondary">
              protein g
            </ThemedText>
            <TextInput value={proteinG} onChangeText={setProteinG} keyboardType="numeric" style={[styles.input, { color: theme.text }]} />
          </View>
          <View style={styles.macroField}>
            <ThemedText type="small" themeColor="textSecondary">
              carbs g
            </ThemedText>
            <TextInput value={carbsG} onChangeText={setCarbsG} keyboardType="numeric" style={[styles.input, { color: theme.text }]} />
          </View>
          <View style={styles.macroField}>
            <ThemedText type="small" themeColor="textSecondary">
              fat g
            </ThemedText>
            <TextInput value={fatG} onChangeText={setFatG} keyboardType="numeric" style={[styles.input, { color: theme.text }]} />
          </View>
        </View>
        <View style={styles.actionRow}>
          <Pressable onPress={handleSave} style={({ pressed }) => [styles.saveButton, pressed && styles.pressed]}>
            <ThemedText type="smallBold">Save</ThemedText>
          </Pressable>
          <Pressable onPress={handleCancel} style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]}>
            <ThemedText type="small" themeColor="textSecondary">
              Cancel
            </ThemedText>
          </Pressable>
        </View>
      </ThemedView>
    );
  }

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.headerRow}>
        <ThemedText type="smallBold">{meal.name}</ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {meal.totals.calories} kcal · P {meal.totals.protein_g}g · C {meal.totals.carbs_g}g · F {meal.totals.fat_g}g
      </ThemedText>
      <View style={styles.actionRow}>
        <Pressable onPress={() => setEditing(true)} style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}>
          <ThemedText type="small">Edit</ThemedText>
        </Pressable>
        <Pressable onPress={handleDelete} style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textSecondary">
            Delete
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
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: Spacing.one,
  },
  nameInput: {
    fontWeight: '700',
  },
  macroRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  macroField: {
    flex: 1,
    gap: 2,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  editButton: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
  deleteButton: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
  saveButton: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.four,
    backgroundColor: '#3c87f7',
  },
  cancelButton: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
  pressed: {
    opacity: 0.7,
  },
});
