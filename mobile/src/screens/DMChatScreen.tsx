import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  Platform,
  KeyboardAvoidingView,
  Animated,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import dayjs from 'dayjs';
import 'dayjs/locale/ru';
import {
  getMessages,
  sendMessage,
  uploadImage,
  deleteMessage,
  editMessage,
  getPinnedMessage,
  pinMessage,
  unpinMessage,
  markRead,
  reactToMessage,
  getReadStatus,
} from '../api/messages';
import type { Message } from '../api/messages';
import { useAuthStore } from '../stores/authStore';
import { useChatStore } from '../stores/chatStore';
import { useWebSocket, sendWsMessage } from '../hooks/useWebSocket';
import MessageBubble from '../components/MessageBubble';
import MessageInput, { type MessageInputHandle } from '../components/MessageInput';
import ChatSearchBar from '../components/ChatSearchBar';
import ImageViewer from '../components/ImageViewer';
import ReportModal from '../components/ReportModal';
import ForwardChatPicker from '../components/ForwardChatPicker';
import { MessageSkeleton } from '../components/SkeletonLoader';
import { useTheme } from '../theme/useTheme';
import { encodeForward } from '../utils/forwardMessage';
import { GROUP_CHAT_ID } from '../config';
import type { RootStackParamList } from '../navigation/AppNavigator';

dayjs.locale('ru');

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'DMChat'>;
  route: RouteProp<RootStackParamList, 'DMChat'>;
};

const DMChatScreen: React.FC<Props> = ({ navigation, route }) => {
  const { chatId, userId: otherUserId, userName } = route.params;
  const { user } = useAuthStore();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const accent = '#F28C00';

  const messages = useChatStore((s) => s.messages[chatId] ?? []);
  const { setMessages, prependMessages, addMessage, setReadReceipts, updateReactions } = useChatStore();
  const readReceipts = useChatStore((s) => s.readReceipts[chatId] ?? {});
  const typingUsers = useChatStore((s) =>
    s.typingUsers.filter(
      (t) => t.chatId === chatId && t.userId !== user?.id && t.expiresAt > Date.now()
    )
  );

  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
  const [reportMessage, setReportMessage] = useState<Message | null>(null);
  const [forwardMessage, setForwardMessage] = useState<Message | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [jumpLoading, setJumpLoading] = useState(false);
  const jumpTargetRef = useRef<string | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<MessageInputHandle>(null);
  const flatListRef = useRef<FlatList>(null);
  const scrollBtnAnim = useRef(new Animated.Value(0)).current;

  const displayMessages = useMemo(() => [...messages].reverse(), [messages]);

  // Scroll to message after it's loaded
  useEffect(() => {
    const target = jumpTargetRef.current;
    if (!target) return;
    const idx = displayMessages.findIndex((m) => m.id === target);
    if (idx >= 0) {
      jumpTargetRef.current = null;
      setJumpLoading(false);
      setTimeout(() => {
        flatListRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.5 });
        setHighlightedMsgId(target);
        setTimeout(() => setHighlightedMsgId(null), 2000);
      }, 200);
    }
  }, [displayMessages]);

  const handleJumpToMessage = useCallback(async (msgId: string) => {
    // Already loaded — just scroll
    const idx = displayMessages.findIndex((m) => m.id === msgId);
    if (idx >= 0) {
      flatListRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.5 });
      setHighlightedMsgId(msgId);
      setTimeout(() => setHighlightedMsgId(null), 2000);
      return;
    }
    // Need to load older messages until found
    jumpTargetRef.current = msgId;
    setJumpLoading(true);
    let currentMsgs = useChatStore.getState().messages[chatId] ?? [];
    let more = hasMore;
    while (more) {
      const oldest = currentMsgs[0];
      if (!oldest) break;
      try {
        const result = await getMessages(chatId, 50, oldest.id);
        prependMessages(chatId, result.messages);
        more = result.hasMore;
        setHasMore(result.hasMore);
        if (result.messages.some((m) => m.id === msgId)) return; // effect will handle scroll
        currentMsgs = useChatStore.getState().messages[chatId] ?? [];
      } catch {
        break;
      }
    }
    // Not found at all
    jumpTargetRef.current = null;
    setJumpLoading(false);
  }, [chatId, displayMessages, hasMore, prependMessages]);

  useEffect(() => {
    navigation.setOptions({
      headerTitle: () => (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => otherUserId && navigation.navigate('UserProfile', { userId: otherUserId })}
        >
          <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{userName}</Text>
        </TouchableOpacity>
      ),
      headerRight: () => (
        <TouchableOpacity
          onPress={() => setShowSearch(true)}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="search" size={26} color={accent} />
        </TouchableOpacity>
      ),
    });
  }, [navigation, userName, otherUserId, accent, colors.text]);

  useWebSocket();

  const { isLoading, error } = useQuery({
    queryKey: ['messages', chatId, 'initial'],
    queryFn: async () => {
      const result = await getMessages(chatId, 50);
      setMessages(chatId, result.messages);
      setHasMore(result.hasMore);
      return result;
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  // Pinned message
  const { data: pinnedMessage } = useQuery({
    queryKey: ['pinned', chatId],
    queryFn: () => getPinnedMessage(chatId),
    staleTime: 60_000,
  });

  // Read receipts — загрузить при входе в чат
  useEffect(() => {
    getReadStatus(chatId)
      .then((receipts) => setReadReceipts(chatId, receipts))
      .catch(() => {});
  }, [chatId, setReadReceipts]);

  const clearUnread = useCallback(() => {
    // Сразу обнуляем в кэше — бейдж исчезает мгновенно
    queryClient.setQueryData<Record<string, number>>(['unread'], (old) => {
      if (!old) return old;
      const updated = { ...old };
      delete updated[chatId];
      return updated;
    });
    markRead(chatId)
      .then(() => queryClient.invalidateQueries({ queryKey: ['unread'] }))
      .catch(() => {});
  }, [chatId, queryClient]);

  useEffect(() => {
    clearUnread();
    queryClient.invalidateQueries({ queryKey: ['chats'] });
  }, [chatId, clearUnread, queryClient]);

  // Перечитываем при новых сообщениях + при выходе из чата
  useEffect(() => {
    if (messages.length === 0) return;
    clearUnread();
    return () => {
      clearUnread();
    };
  }, [chatId, messages.length, clearUnread]);

  // Scroll-to-bottom button animation
  useEffect(() => {
    Animated.timing(scrollBtnAnim, {
      toValue: showScrollBtn ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [showScrollBtn, scrollBtnAnim]);

  const handleScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset } = e.nativeEvent;
    setShowScrollBtn(contentOffset.y > 300);
  }, []);

  const sendMutation = useMutation({
    mutationFn: ({ content, type }: { content: string; type: 'text' | 'image' }) =>
      sendMessage({
        chatId,
        content,
        type,
        replyToId: replyTo?.id ?? null,
      }),
    onSuccess: (newMsg) => {
      if (newMsg?.id) addMessage(newMsg);
      setReplyTo(null);
      queryClient.invalidateQueries({ queryKey: ['chats'] });
      setTimeout(() => flatListRef.current?.scrollToOffset({ offset: 0, animated: true }), 100);
    },
    onError: () => {
      Alert.alert('Ошибка', 'Не удалось отправить сообщение');
    },
  });

  const editMutation = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      editMessage(id, content),
    onSuccess: (updatedMsg) => {
      useChatStore.getState().updateMessage(updatedMsg.id, chatId, {
        content: updatedMsg.content ?? undefined,
        updatedAt: updatedMsg.updatedAt ?? new Date().toISOString(),
        isEdited: true,
      });
      setEditingMessage(null);
      inputRef.current?.clear();
    },
    onError: () => {
      Alert.alert('Ошибка', 'Не удалось отредактировать сообщение');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteMessage,
    onSuccess: (_, messageId) => {
      useChatStore.getState().deleteMessage(messageId, chatId);
    },
  });

  const handleSend = async (content: string, type: 'text' | 'image' = 'text') => {
    if (editingMessage && type === 'text') {
      await editMutation.mutateAsync({ id: editingMessage.id, content });
    } else {
      await sendMutation.mutateAsync({ content, type });
    }
  };

  const handleUploadImage = async (uri: string): Promise<string> => {
    return uploadImage(uri);
  };

  const handleEditMessage = (msg: Message) => {
    setEditingMessage(msg);
    setReplyTo(null);
    inputRef.current?.setText(msg.content);
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  const handleCancelEdit = () => {
    setEditingMessage(null);
    inputRef.current?.clear();
  };

  const handleReact = async (messageId: string, emoji: string) => {
    try {
      const reactions = await reactToMessage(messageId, emoji);
      updateReactions(messageId, reactions);
    } catch {}
  };

  const handlePin = async (messageId: string) => {
    try {
      if (pinnedMessage && pinnedMessage.id !== messageId) {
        await unpinMessage(pinnedMessage.id).catch(() => {});
      }
      await pinMessage(messageId);
      await queryClient.invalidateQueries({ queryKey: ['pinned', chatId] });
      await queryClient.refetchQueries({ queryKey: ['pinned', chatId] });
    } catch (e: any) {
      const msg = e?.response?.data?.error ?? e?.message ?? 'Не удалось закрепить сообщение';
      Alert.alert('Ошибка', String(msg));
    }
  };

  const handleForward = (msg: Message) => {
    setForwardMessage(msg);
  };

  const handleForwardToChat = async (chat: { id: string; type: string; name: string | null; participants: any[] }) => {
    if (!forwardMessage) return;
    const senderName = `${forwardMessage.sender?.firstName ?? ''} ${forwardMessage.sender?.lastName ?? ''}`.trim();
    const fwdContent = encodeForward(
      senderName,
      forwardMessage.type === 'image' ? forwardMessage.content : forwardMessage.content,
      forwardMessage.type === 'image' ? 'image' : 'text',
    );
    try {
      await sendMessage({ chatId: chat.id, content: fwdContent, type: 'text' });
      setForwardMessage(null);
      if (chat.id === chatId) {
        // Already here
      } else if (chat.id === GROUP_CHAT_ID) {
        navigation.goBack();
      } else if (chat.type === 'group') {
        navigation.replace('GroupCustomChat', { chatId: chat.id, groupName: chat.name ?? 'Группа' });
      } else {
        const other = chat.participants.find((p: any) => p.id !== user?.id) ?? chat.participants[0];
        navigation.replace('DMChat', { chatId: chat.id, userId: other?.id ?? '', userName: chat.name ?? '' });
      }
    } catch {
      Alert.alert('Ошибка', 'Не удалось переслать сообщение');
    }
  };

  const handleLoadMore = async () => {
    if (!hasMore || loadingMore || messages.length === 0) return;
    const oldest = messages[0];
    if (!oldest) return;
    setLoadingMore(true);
    try {
      const result = await getMessages(chatId, 50, oldest.id);
      prependMessages(chatId, result.messages);
      setHasMore(result.hasMore);
    } catch {}
    setLoadingMore(false);
  };

  const handleTyping = () => {
    sendWsMessage({ type: 'typing:start', payload: { chatId } });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      sendWsMessage({ type: 'typing:stop', payload: { chatId } });
    }, 3000);
  };

  const scrollToBottom = () => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const scrollToPinnedMessage = () => {
    if (!pinnedMessage) return;
    const idx = displayMessages.findIndex((m) => m.id === pinnedMessage.id);
    if (idx >= 0) {
      flatListRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.5 });
    }
  };

  const renderItem = ({ item, index }: { item: Message; index: number }) => {
    const next = displayMessages[index + 1];
    const showDate = !next || !dayjs(item.createdAt).isSame(dayjs(next.createdAt), 'day');
    const isHighlighted = item.id === highlightedMsgId;
    return (
      <View key={item.id} style={isHighlighted ? { backgroundColor: colors.honeyLight, borderRadius: 12 } : undefined}>
        <MessageBubble
          message={item}
          currentUser={user!}
          readReceipts={readReceipts}
          chatType="direct"
          onReply={setReplyTo}
          onEdit={handleEditMessage}
          onDelete={(id) => deleteMutation.mutate(id)}
          onImagePress={setFullscreenImage}
          onReact={handleReact}
          onForward={handleForward}
          onPin={handlePin}
          onReport={setReportMessage}
          onAvatarPress={(uid) => navigation.navigate('UserProfile', { userId: uid })}
        />
        {showDate && (
          <View style={styles.dateSeparator}>
            <Text style={[styles.dateSeparatorText, { color: colors.textMuted, backgroundColor: colors.bgPanel }]}>
              {dayjs(item.createdAt).format('D MMMM YYYY')}
            </Text>
          </View>
        )}
      </View>
    );
  };

  if (isLoading) {
    return (
      <View style={[styles.skeletonContainer, { backgroundColor: colors.bg }]}>
        {[false, true, false, false, true].map((isOwn, i) => (
          <MessageSkeleton key={i} isOwn={isOwn} />
        ))}
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <Text style={[styles.errorText, { color: colors.error }]}>Ошибка загрузки чата</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]} edges={['bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 100}
      >

      {/* Pinned message */}
      {pinnedMessage && (
        <TouchableOpacity
          style={[styles.pinnedBar, { backgroundColor: colors.honeyLight, borderBottomColor: colors.border }]}
          onPress={scrollToPinnedMessage}
          activeOpacity={0.7}
        >
          <Ionicons name="pin" size={18} color={accent} style={{ marginRight: 8 }} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.pinnedLabel, { color: accent }]}>Закреплено</Text>
            <Text style={[styles.pinnedText, { color: colors.textMuted }]} numberOfLines={1}>
              {pinnedMessage.type === 'image' ? '🖼 Изображение' : pinnedMessage.content}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
        </TouchableOpacity>
      )}

      <View style={{ flex: 1 }}>
        <FlatList
          ref={flatListRef}
          inverted
          data={displayMessages}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          windowSize={11}
          maxToRenderPerBatch={15}
          removeClippedSubviews={Platform.OS === 'android'}
          onScroll={handleScroll}
          scrollEventThrottle={100}
          contentContainerStyle={[
            styles.list,
            displayMessages.length === 0 && styles.listEmpty,
          ]}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.3}
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.loadMoreIndicator}>
                <ActivityIndicator color={colors.honey} size="small" />
              </View>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyEmoji}>💬</Text>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                Начните разговор
              </Text>
              <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
                Напишите первое сообщение!
              </Text>
            </View>
          }
          onScrollToIndexFailed={() => {}}
        />

        {/* Scroll-to-bottom FAB */}
        <Animated.View
          style={[
            styles.scrollFab,
            {
              backgroundColor: accent,
              opacity: scrollBtnAnim,
              transform: [{ scale: scrollBtnAnim }],
            },
          ]}
          pointerEvents={showScrollBtn ? 'auto' : 'none'}
        >
          <TouchableOpacity onPress={scrollToBottom} style={styles.scrollFabInner}>
            <Ionicons name="chevron-down" size={22} color="#fff" />
          </TouchableOpacity>
        </Animated.View>
      </View>

      {typingUsers.length > 0 && (
        <View style={[styles.typingIndicator, { backgroundColor: colors.bg, borderTopColor: colors.border }]}>
          <Text style={[styles.typingText, { color: colors.textMuted }]}>
            {`✍️ ${userName} печатает...`}
          </Text>
        </View>
      )}

      <MessageInput
        ref={inputRef}
        onSend={handleSend}
        onUploadImage={handleUploadImage}
        accentColor={accent}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        onTyping={handleTyping}
        editingMessage={editingMessage}
        onCancelEdit={handleCancelEdit}
      />

      </KeyboardAvoidingView>

      <ImageViewer uri={fullscreenImage} onClose={() => setFullscreenImage(null)} />

      <ChatSearchBar
        chatId={chatId}
        visible={showSearch}
        onClose={() => setShowSearch(false)}
        onJump={handleJumpToMessage}
      />

      {jumpLoading && (
        <View style={styles.jumpOverlay}>
          <View style={[styles.jumpBox, { backgroundColor: colors.bgPanel }]}>
            <ActivityIndicator color={colors.honey} size="small" />
            <Text style={[styles.jumpText, { color: colors.text }]}>Загрузка сообщения…</Text>
          </View>
        </View>
      )}

      {reportMessage && (
        <ReportModal
          visible={!!reportMessage}
          onClose={() => setReportMessage(null)}
          reportedUserId={reportMessage.senderId}
          reportedUserName={`${reportMessage.sender?.firstName ?? ''} ${reportMessage.sender?.lastName ?? ''}`}
          messageId={reportMessage.id}
        />
      )}

      <ForwardChatPicker
        visible={!!forwardMessage}
        onClose={() => setForwardMessage(null)}
        onSelect={handleForwardToChat}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  skeletonContainer: { flex: 1, paddingTop: 16 },
  list: { paddingVertical: 4 },
  listEmpty: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorText: { fontSize: 16, marginBottom: 12 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60, paddingHorizontal: 32 },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '600', marginBottom: 8 },
  emptySubtitle: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  loadMoreIndicator: { paddingVertical: 8, alignItems: 'center' },
  typingIndicator: { paddingHorizontal: 16, paddingVertical: 8, borderTopWidth: 1 },
  typingText: { fontSize: 13, fontStyle: 'italic' },
  dateSeparator: { alignItems: 'center', marginVertical: 6 },
  dateSeparatorText: { fontSize: 12, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' },
  pinnedBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1 },
  pinnedLabel: { fontSize: 11, fontWeight: '700' },
  pinnedText: { fontSize: 12, marginTop: 1 },
  scrollFab: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  scrollFabInner: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jumpOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  jumpBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 16,
    gap: 10,
  },
  jumpText: { fontSize: 15, fontWeight: '500' },
});

export default DMChatScreen;
