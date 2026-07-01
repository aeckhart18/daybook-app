import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import type { FoodEntry } from '@/types';

export function EntryListItem({ entry }: { entry: FoodEntry }) {
  const time = new Date(entry.timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  return (
    <ThemedView type="backgroundElement" style={styles.row}>
      <View style={styles.textColumn}>
        <ThemedText type="smallBold">{entry.food_name}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {[entry.quantity_label, time].filter(Boolean).join(' · ')}
        </ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {entry.calories} kcal
      </ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  textColumn: {
    gap: 2,
  },
});
