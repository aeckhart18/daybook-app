import { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatBubble } from '@/components/log/chat-bubble';
import { ChatInput } from '@/components/log/chat-input';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { dayKey } from '@/lib/date';
import { generateId } from '@/lib/ids';
import { generateReplyText } from '@/lib/insight';
import { parseLogText, resolveRecipeFromIngredients } from '@/lib/parser';
import {
  appendFoodEntries,
  getChatHistory,
  getDayLog,
  getSavedMeals,
  saveChatHistory,
  upsertSavedMealByName,
} from '@/lib/storage';
import type { ChatEntry, ChatMessage, FoodEntry, ParsedFoodEntry } from '@/types';

const MESSAGE_TTL_MS = 10 * 60 * 1000;

// Chat messages are conversational scratch space, not the source of truth for
// logged food (that lives permanently in the DayLog/Home totals) — so it's safe to
// let old messages quietly expire and keep the thread from accumulating forever.
function pruneOldMessages(messages: ChatMessage[]): ChatMessage[] {
  const cutoff = Date.now() - MESSAGE_TTL_MS;
  return messages.filter((message) => new Date(message.timestamp).getTime() >= cutoff);
}

export default function LogScreen() {
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentDayKey, setCurrentDayKey] = useState(dayKey());
  // When the assistant just asked "what's in <name>?", the next message is treated
  // as the answer (an ingredient list) rather than a new independent log entry —
  // this expires after exactly one turn, matching the spec's "stale, unanswered
  // recipe request" rule.
  const [pendingRecipeRequest, setPendingRecipeRequest] = useState<{ foodName: string } | null>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  function loadForDay(key: string) {
    setCurrentDayKey(key);
    // A pending recipe request from a previous day makes no sense to carry over —
    // a new day is a clean slate for the conversation.
    setPendingRecipeRequest(null);
    getChatHistory(key).then((history) => {
      const pruned = pruneOldMessages(history);
      setMessages(pruned);
      if (pruned.length !== history.length) {
        saveChatHistory(key, pruned);
      }
    });
  }

  useEffect(() => {
    loadForDay(dayKey());
  }, []);

  useEffect(() => {
    // Re-check every 30s: prunes messages older than 10 minutes, and also detects
    // whether a new calendar day has begun (e.g. the screen was left open across
    // midnight) — if so, reload fresh for that day rather than showing yesterday's
    // conversation next to today's.
    const interval = setInterval(() => {
      const key = dayKey();
      if (key !== currentDayKey) {
        loadForDay(key);
        return;
      }
      setMessages((current) => {
        const pruned = pruneOldMessages(current);
        if (pruned.length !== current.length) {
          saveChatHistory(key, pruned);
        }
        return pruned;
      });
    }, 30000);
    return () => clearInterval(interval);
  }, [currentDayKey]);

  useEffect(() => {
    // The native tab bar sits below our screen, so its clearance padding is only
    // needed while it's actually visible. Once the keyboard opens it covers the tab
    // bar anyway, and KeyboardAvoidingView already pushes content above it — keeping
    // our extra padding on top of that would leave a blank gap between the input and
    // the keyboard.
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  async function persist(next: ChatMessage[]) {
    setMessages(next);
    await saveChatHistory(dayKey(), next);
  }

  async function handleSend(text: string) {
    const now = new Date().toISOString();
    const userMessage: ChatMessage = { id: generateId(), role: 'user', text, timestamp: now };

    if (pendingRecipeRequest) {
      const combined = resolveRecipeFromIngredients(text, pendingRecipeRequest.foodName);
      const combinedEntry: ChatEntry = { ...combined, confirmed: false, offerSaveAsMeal: true };
      const assistantMessage: ChatMessage = {
        id: generateId(),
        role: 'assistant',
        text: generateReplyText([combined]),
        timestamp: now,
        entries: [combinedEntry],
      };
      setPendingRecipeRequest(null);
      await persist(pruneOldMessages([...messages, userMessage, assistantMessage]));
      return;
    }

    // A USDA lookup is a real network call — show an immediate "…" placeholder so the
    // chat doesn't feel frozen while it resolves. Only shown in-memory (setMessages),
    // never persisted to storage — the final persist below writes the real result in
    // its place, keyed to the same message id so the card doesn't visually jump.
    const assistantId = generateId();
    const loadingMessage: ChatMessage = { id: assistantId, role: 'assistant', text: '…', timestamp: now };
    setMessages([...messages, userMessage, loadingMessage]);

    const [savedMeals, yesterdayFood] = await Promise.all([
      getSavedMeals(),
      getDayLog(dayKey(new Date(Date.now() - 86400000))).then((log) => log.food),
    ]);
    const parsed = await parseLogText(text, { savedMeals, yesterdayFood });
    const unmatched = parsed.filter((entry) => entry.needs_recipe);
    const resolved = parsed.filter((entry) => !entry.needs_recipe);

    // Only the first unrecognized item per message becomes a pending recipe
    // request in v1 — any additional unmatched items beyond that are dropped
    // rather than stacking multiple concurrent clarification threads.
    setPendingRecipeRequest(unmatched.length > 0 ? { foodName: unmatched[0].food_name } : null);

    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      text: generateReplyText(parsed),
      timestamp: now,
      entries: resolved.map((entry) => ({ ...entry, confirmed: false })),
    };

    await persist(pruneOldMessages([...messages, userMessage, assistantMessage]));
  }

  async function handleConfirmEntry(
    messageId: string,
    entryIndex: number,
    finalEntry: ParsedFoodEntry,
    saveAsMealName: string | null,
  ) {
    const stamped: FoodEntry = { ...finalEntry, id: generateId(), timestamp: new Date().toISOString() };
    await appendFoodEntries(dayKey(), [stamped]);

    if (saveAsMealName) {
      await upsertSavedMealByName(saveAsMealName, {
        calories: finalEntry.calories,
        protein_g: finalEntry.protein_g,
        carbs_g: finalEntry.carbs_g,
        fat_g: finalEntry.fat_g,
        fiber_g: finalEntry.fiber_g,
        sugar_g: finalEntry.sugar_g,
        sodium_mg: finalEntry.sodium_mg,
        saturated_fat_g: finalEntry.saturated_fat_g,
        vitamin_c_mg: finalEntry.vitamin_c_mg,
        vitamin_d_mcg: finalEntry.vitamin_d_mcg,
        calcium_mg: finalEntry.calcium_mg,
        iron_mg: finalEntry.iron_mg,
        potassium_mg: finalEntry.potassium_mg,
      });
    }

    const next = messages.map((message) => {
      if (message.id !== messageId || !message.entries) return message;
      const entries = message.entries.map((entry, index) =>
        index === entryIndex ? { ...finalEntry, confirmed: true } : entry,
      );
      return { ...message, entries };
    });

    await persist(next);
  }

  async function handleDismissEntry(messageId: string, entryIndex: number) {
    const next = messages.map((message) => {
      if (message.id !== messageId || !message.entries) return message;
      return { ...message, entries: message.entries.filter((_, index) => index !== entryIndex) };
    });
    await persist(next);
  }

  return (
    <ThemedView style={styles.flex}>
      <KeyboardAvoidingView style={styles.flex} behavior="height">
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + Spacing.three }]}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}>
          {messages.map((message) => (
            <ChatBubble
              key={message.id}
              message={message}
              onConfirmEntry={handleConfirmEntry}
              onDismissEntry={handleDismissEntry}
            />
          ))}
        </ScrollView>
        <View style={{ paddingBottom: keyboardVisible ? 0 : insets.bottom + BottomTabInset }}>
          <ChatInput onSend={handleSend} />
        </View>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
  },
});
