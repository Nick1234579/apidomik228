import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  Modal,
  Platform,
  KeyboardAvoidingView,
  Animated,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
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
} from '../api/messages';
import type { Message } from '../api/messages';
import { useAuthStore } from '../stores/authStore';
import { useChatStore } from '../stores/chatStore';
import { useWebSocket, sendWsMessage } from '../hooks/useWebSocket';
import MessageBubble from '../components/MessageBubble';
import MessageInput, { type MessageInputHandle } from '../components/MessageInput';
import ChatSearchBar from '../components/ChatSearchBar';
import GroupMembersSheet from '../components/GroupMembersSheet';
import ReportModal from '../components/ReportModal';
import { MessageSkeleton } from '../components/SkeletonLoader';
import { useTheme } from '../theme/useTheme';
import type { RootStackParamList } from '../navigation/AppNavigator';

dayjs.locale('ru');

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'GroupCustomChat'>;
  route: RouteProp<RootStackParamList, 'GroupCustomChat'>;
};

const GroupCustomChatScreen: React.FC<Props> = ({ navigation, route }) => {
  const { chatId, groupName } = route.params;
  const { user } = useAuthStore();
  const { colors } = useTheme();
  const queryClient = useQueryClient();

  const messages = useChatStore((s) => s.messages[chatId] ?? []);
  const { setMessages, prependMessages, addMessage } = useChatStore();
  const typingUsers = useChatStore((s) =>
    s.typingUsers.filter(
      (t) => t.chatId === chatId && t.userId !== user?.id && t.expiresAt > Date.now()
    )
  );

  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
  const [reportMessage, setReportMessage] = useState<Message | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [jumpLoading, setJumpLoading] = useState(false);
  const jumpTargetRef = useRef<string | null>(null);
  const flatListRef = useRef<FlatList>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<MessageInputHandle>(null);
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
    const idx = displayMessages.findIndex((m) => m.id === msgId);
    if (idx >= 0) {
      flatListRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.5 });
      setHighlightedMsgId(msgId);
      setTimeout(() => setHighlightedMsgId(null), 2000);
      return;
    }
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
        if (result.messages.some((m) => m.id === msgId)) return;
        currentMsgs = useChatStore.getState().messages[chatId] ?? [];
      } catch {
        break;
      }
    }
    jumpTargetRef.current = null;
    setJumpLoading(false);
  }, [chatId, displayMessages, hasMore, prependMessages]);
  const isMod = user?.role === 'owner' || user?.role === 'moderator';

  useEffect(() => {
    navigation.setOptions({
      title: groupName,
      headerRight: () => (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity onPress={() => setShowMembers(true)} style={{ padding: 4 }}>
            <Ionicons name="people" size={24} color={colors.honey} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setShowSearch(true)} style={{ padding: 10 }}>
            <Ionicons name="search" size={24} color={colors.honey} />
          </TouchableOpacity>
        </View>
      ),
    });
  }, [navigation, groupName, colors.honey]);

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

  const { data: pinnedMessage } = useQuery({
    queryKey: ['pinned', chatId],
    queryFn: () => getPinnedMessage(chatId),
    staleTime: 60_000,
  });

  const clearUnread = useCallback(() => {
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
      sendMessage({ chatId, content, type, replyToId: replyTo?.id ?? null }),
    onSuccess: (newMsg) => {
      if (newMsg?.id) addMessage(newMsg);
      setReplyTo(null);
      setTimeout(() => flatListRef.current?.scrollToOffset({ offset: 0, animated: true }), 100);
    },
    onError: () => Alert.alert('Ошибка', 'Не удалось отправить сообщение'),
  });

  const editMutation = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) => editMessage(id, content),
    onSuccess: (updatedMsg) => {
      useChatStore.getState().updateMessage(updatedMsg.id, chatId, {
        content: updatedMsg.content ?? undefined,
        updatedAt: updatedMsg.updatedAt ?? new Date().toISOString(),
        isEdited: true,
      });
      setEditingMessage(null);
      inputRef.current?.clear();
    },
    onError: () => Alert.alert('Ошибка', 'Не удалось отредактировать сообщение'),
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

  const handleUploadImage = (uri: string) => uploadImage(uri);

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
    try { await reactToMessage(messageId, emoji); } catch {}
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
    const forwarded = `↩ Переслано от ${msg.sender?.firstName ?? ''} ${msg.sender?.lastName ?? ''}:\n${msg.content}`;
    inputRef.current?.setText(forwarded);
    setTimeout(() => inputRef.current?.focus(), 100);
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

  const scrollToBottom = () => flatListRef.current?.scrollToOffset({ offset: 0, animated: true });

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
          chatType="group"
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
        {pinnedMessage && (
          <TouchableOpacity
            style={[styles.pinnedBar, { backgroundColor: colors.honeyLight, borderBottomColor: colors.border }]}
            onPress={scrollToPinnedMessage}
            activeOpacity={0.7}
          >
            <Ionicons name="pin" size={18} color={colors.honey} style={{ marginRight: 8 }} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: colors.honey }}>Закреплено</Text>
              <Text style={{ fontSize: 12, marginTop: 1, color: colors.textMuted }} numberOfLines={1}>
                {pinnedMessage.type === 'image' ? '🖼 Изображение' : pinnedMessage.content}
              </Text>
            </View>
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
            contentContainerStyle={[styles.list, displayMessages.length === 0 && styles.listEmpty]}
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
                <Text style={{ fontSize: 48, marginBottom: 12 }}>💬</Text>
                <Text style={[styles.emptyTitle, { color: colors.text }]}>Чат пока пустой</Text>
              </View>
            }
            onScrollToIndexFailed={() => {}}
          />

          <Animated.View
            style={[styles.scrollFab, { backgroundColor: colors.honey, opacity: scrollBtnAnim, transform: [{ scale: scrollBtnAnim }] }]}
            pointerEvents={showScrollBtn ? 'auto' : 'none'}
          >
            <TouchableOpacity onPress={scrollToBottom} style={styles.scrollFabInner}>
              <Ionicons name="chevron-down" size={22} color="#fff" />
            </TouchableOpacity>
          </Animated.View>
        </View>

        {typingUsers.length > 0 && (
          <View style={[styles.typingIndicator, { backgroundColor: colors.bg, borderTopColor: colors.border }]}>
            <Text style={{ fontSize: 12, fontStyle: 'italic', color: colors.textMuted }}>✍️ кто-то печатает...</Text>
          </View>
        )}

        <MessageInput
          ref={inputRef}
          onSend={handleSend}
          onUploadImage={handleUploadImage}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          onTyping={handleTyping}
          editingMessage={editingMessage}
          onCancelEdit={handleCancelEdit}
        />
      </KeyboardAvoidingView>

      <Modal visible={!!fullscreenImage} transparent onRequestClose={() => setFullscreenImage(null)}>
        <View style={styles.imageModal}>
          <TouchableOpacity style={styles.imageModalClose} onPress={() => setFullscreenImage(null)}>
            <Ionicons name="close" size={28} color="#fff" />
          </TouchableOpacity>
          {fullscreenImage && <Image source={{ uri: fullscreenImage }} cachePolicy="disk" style={styles.fullscreenImage} contentFit="contain" />}
        </View>
      </Modal>

      <ChatSearchBar
        chatId={chatId}
        visible={showSearch}
        onClose={() => setShowSearch(false)}
        onJump={handleJumpToMessage}
      />

      <GroupMembersSheet
        chatId={chatId}
        visible={showMembers}
        onClose={() => setShowMembers(false)}
        isMod={isMod}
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
  typingIndicator: { paddingHorizontal: 12, paddingVertical: 4, borderTopWidth: 1 },
  dateSeparator: { alignItems: 'center', marginVertical: 6 },
  dateSeparatorText: { fontSize: 12, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' },
  imageModal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center', alignItems: 'center' },
  imageModalClose: { position: 'absolute', top: 50, right: 16, zIndex: 10, padding: 8 },
  fullscreenImage: { width: '100%', height: '80%' },
  pinnedBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1 },
  scrollFab: { position: 'absolute', bottom: 16, right: 16, width: 44, height: 44, borderRadius: 22, elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4 },
  scrollFabInner: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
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

export default GroupCustomChatScreen;
