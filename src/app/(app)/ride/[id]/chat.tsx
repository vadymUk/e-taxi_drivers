import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-provider';
import { useChat, useMarkChatRead, useSendMessage, type ChatMessage } from '@/features/chat/api';
import { isActiveRideStatus, useOrder } from '@/features/orders/api';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatTime } from '@/lib/format';
import { personName } from '@/lib/names';

const MAX_LENGTH = 2000;
const QUICK_REPLIES = ['onMyWay', 'arrived', 'late5'] as const;

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const keyboardShown = useKeyboardShown();
  const { session } = useAuth();
  const myId = session?.user.id;

  const ride = useOrder(id);
  // The chat belongs to the driver's accepted offer. It stays readable after
  // the ride ends; writing is open only while the ride is active.
  const offer = ride.data?.offers[0];
  const offerId = offer?.status === 'accepted' ? offer.id : null;
  const passenger = ride.data?.passenger;
  const canWrite =
    !!ride.data && isActiveRideStatus(ride.data.status) && !!offerId && ride.data.accepted_offer_id === offerId;
  const chat = useChat(offerId);

  // Opening the chat (or a new message arriving while it is open) reads it.
  const { mutate: markRead } = useMarkChatRead(offerId);
  const hasUnread = !!chat.data?.some((m) => m.sender_id !== myId && !m.read_at && !m.pending);
  useEffect(() => {
    if (hasUnread) markRead();
  }, [hasUnread, markRead]);

  const title = <Stack.Screen options={{ title: passenger ? personName(t, passenger.full_name) : t('chat.title') }} />;

  if (ride.isPending || (offerId && chat.isPending)) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        {title}
        <ActivityIndicator color={theme.textSecondary} />
      </View>
    );
  }

  const error = ride.error ?? chat.error;
  if (error || !offerId) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        {title}
        <ThemedText themeColor={error ? 'danger' : 'textSecondary'} style={styles.centerText}>
          {error ? errorMessage(error) : t('chat.noChat')}
        </ThemedText>
        {error ? (
          <Button
            title={t('common.retry')}
            variant="secondary"
            onPress={() => void Promise.all([ride.refetch(), chat.refetch()])}
          />
        ) : null}
      </View>
    );
  }

  const messages = chat.data ?? [];
  const bottomInset = keyboardShown ? Spacing.two : insets.bottom + Spacing.two;

  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      style={[styles.flex, { backgroundColor: theme.background }]}>
      {title}
      {messages.length === 0 ? (
        <View style={styles.empty}>
          <ThemedText themeColor="textSecondary" style={styles.centerText}>
            {canWrite ? t('chat.empty') : t('chat.emptyClosed')}
          </ThemedText>
        </View>
      ) : (
        <FlatList
          // Inverted, so the newest message sits at the bottom and the list opens there.
          inverted
          data={[...messages].reverse()}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => <Bubble message={item} mine={item.sender_id === myId} />}
          contentContainerStyle={styles.list}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
        />
      )}

      {canWrite ? (
        <Composer offerId={offerId} bottomInset={bottomInset} />
      ) : (
        <ThemedView type="backgroundElement" style={[styles.closed, { paddingBottom: insets.bottom + Spacing.three }]}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
            {t('chat.closed')}
          </ThemedText>
        </ThemedView>
      )}
    </KeyboardAvoidingView>
  );
}

function Bubble({ message, mine }: { message: ChatMessage; mine: boolean }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const language = useLanguage();

  const sent = new Date(message.created_at);
  const time = isToday(sent) ? formatTime(sent, language) : formatDateTime(sent, language);
  const state = message.pending ? t('chat.sending') : message.read_at ? t('chat.read') : t('chat.sent');

  return (
    <View
      style={[
        styles.bubble,
        mine
          ? [styles.mine, { backgroundColor: theme.tint }]
          : [styles.theirs, { backgroundColor: theme.backgroundElement }],
        message.pending && styles.pending,
      ]}>
      <ThemedText selectable style={mine ? { color: theme.onTint } : undefined}>
        {message.body}
      </ThemedText>
      <ThemedText type="small" style={[styles.meta, { color: mine ? theme.onTint : theme.textSecondary }]}>
        {mine ? `${time} · ${state}` : time}
      </ThemedText>
    </View>
  );
}

function Composer({ offerId, bottomInset }: { offerId: string; bottomInset: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [text, setText] = useState('');
  const send = useSendMessage(offerId);

  // Typed text leaves the field at once and comes back if sending fails.
  const submit = (body: string, fromInput: boolean) => {
    const trimmed = body.trim();
    if (!trimmed || send.isPending) return;
    if (fromInput) setText('');
    send.mutate(trimmed, {
      onError: () => {
        if (fromInput) setText((current) => current || trimmed);
      },
    });
  };
  const canSend = text.trim().length > 0 && !send.isPending;

  return (
    <View style={[styles.composer, { borderTopColor: theme.border, paddingBottom: bottomInset }]}>
      {send.isError ? (
        <ThemedText type="small" themeColor="danger">
          {errorMessage(send.error)}
        </ThemedText>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.quick}>
        {QUICK_REPLIES.map((key) => (
          <Pressable
            key={key}
            accessibilityRole="button"
            disabled={send.isPending}
            onPress={() => submit(t(`chat.quick.${key}`), false)}
            style={({ pressed }) => [
              styles.chip,
              { backgroundColor: theme.backgroundElement },
              pressed && styles.pressed,
            ]}>
            <ThemedText type="small">{t(`chat.quick.${key}`)}</ThemedText>
          </Pressable>
        ))}
      </ScrollView>
      <View style={styles.inputRow}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t('chat.placeholder')}
          placeholderTextColor={theme.textSecondary}
          accessibilityLabel={t('chat.placeholder')}
          multiline
          maxLength={MAX_LENGTH}
          style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('chat.send')}
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          hitSlop={8}
          onPress={() => submit(text, true)}
          style={({ pressed }) => [
            styles.send,
            { backgroundColor: theme.tint },
            pressed && styles.pressed,
            !canSend && styles.disabled,
          ]}>
          <SymbolView
            name={{ ios: 'arrow.up', android: 'send', web: 'send' }}
            tintColor={theme.onTint}
            size={20}
          />
        </Pressable>
      </View>
    </View>
  );
}

/** The keyboard covers the home indicator, so the composer drops its safe-area padding while it is up. */
function useKeyboardShown() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setShown(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setShown(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return shown;
}

function isToday(date: Date) {
  return date.toDateString() === new Date().toDateString();
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  centerText: {
    textAlign: 'center',
  },
  empty: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.four,
  },
  list: {
    padding: Spacing.three,
    gap: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  bubble: {
    maxWidth: '80%',
    borderRadius: Radius.large,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.half,
  },
  mine: {
    alignSelf: 'flex-end',
    borderBottomRightRadius: Radius.small,
  },
  theirs: {
    alignSelf: 'flex-start',
    borderBottomLeftRadius: Radius.small,
  },
  pending: {
    opacity: 0.6,
  },
  meta: {
    fontSize: 12,
    opacity: 0.8,
  },
  composer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.two,
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  quick: {
    gap: Spacing.two,
  },
  chip: {
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: Radius.large,
    paddingHorizontal: Spacing.three,
    paddingTop: 11,
    paddingBottom: 11,
    fontSize: 17,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.75,
  },
  disabled: {
    opacity: 0.4,
  },
  closed: {
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.three,
  },
});
