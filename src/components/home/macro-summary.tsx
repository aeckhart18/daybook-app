import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

interface MacroSummaryProps {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export function MacroSummary({ calories, protein_g, carbs_g, fat_g }: MacroSummaryProps) {
  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="title" style={styles.calorieNumber}>
        {calories}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        calories today
      </ThemedText>

      <View style={styles.macroRow}>
        <MacroStat label="protein" value={protein_g} />
        <MacroStat label="carbs" value={carbs_g} />
        <MacroStat label="fat" value={fat_g} />
      </View>
    </ThemedView>
  );
}

function MacroStat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.macroStat}>
      <ThemedText type="smallBold">{value}g</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.four,
    alignItems: 'center',
    gap: Spacing.one,
  },
  calorieNumber: {
    fontSize: 40,
    lineHeight: 44,
  },
  macroRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginTop: Spacing.three,
  },
  macroStat: {
    alignItems: 'center',
    gap: 2,
  },
});
