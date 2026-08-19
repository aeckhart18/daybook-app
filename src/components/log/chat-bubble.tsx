import { StyleSheet, View } from 'react-native';

import { FoodConfirmCard } from '@/components/log/food-confirm-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import type { ChatMessage, ParsedFoodEntry } from '@/types';

interface ChatBubbleProps {
  message: ChatMessage;
  onConfirmEntry: (messageId: string, entryIndex: number, finalEntry: ParsedFoodEntry, saveAsMealName: string | null) => void;
  onDismissEntry: (messageId: string, entryIndex: number) => void;
}

export function ChatBubble({ message, onConfirmEntry, onDismissEntry }: ChatBubbleProps) {
  const isUser = message.role === 'user';

  return (
    <View style={[styles.row, isUser && styles.rowUser]}>
      <ThemedView type={isUser ? 'backgroundSelected' : 'backgroundElement'} style={styles.bubble}>
        <ThemedText>{message.text}</ThemedText>
      </ThemedView>

      {message.entries?.map((entry, index) => (
        <FoodConfirmCard
          key={index}
          entry={entry}
          onConfirm={(finalEntry, saveAsMealName) => onConfirmEntry(message.id, index, finalEntry, saveAsMealName)}
          onDismiss={() => onDismissEntry(message.id, index)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: Spacing.two,
    marginBottom: Spacing.three,
    maxWidth: '90%',
  },
  rowUser: {
    alignSelf: 'flex-end',
  },
  bubble: {
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
