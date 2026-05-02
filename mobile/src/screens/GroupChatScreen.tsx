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
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/AppNavigator';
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
} from '../api/messages';
import type { Message } from '../api/messages';
import { getOnlineCount, getUsers } from '../api/users';
import { useAuthStore } from '../stores/authStore';
import { useChatStore } from '../stores/chatStore';
import { useWebSocket } from '../hooks/useWebSocket';
import { sendWsMessage } from '../hooks/useWebSocket';
import MessageBubble from '../components/MessageBubble';
import MessageInput, { type MessageInputHandle } from '../components/MessageInput';
import ChatSearchBar from '../components/ChatSearchBar';
import OwnerBanner from '../components/OwnerBanner';
import ImageViewer from '../components/ImageViewer';
import ReportModal from '../components/ReportModal';
import ForwardChatPicker from '../components/ForwardChatPicker';
import ImageMicroPreview from '../components/ImageMicroPreview';
import { MessageSkeleton } from '../components/SkeletonLoader';
import { useTheme } from '../theme/useTheme';
import { encodeForward } from '../utils/forwardMessage';
import { parseImageContent } from '../utils/imageCaption';
import { GROUP_CHAT_ID } from '../config';
import { dmScreenParamsFromChat, groupCustomScreenParamsFromChat } from '../api/chats';

dayjs.locale('ru');

const GroupChatScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user } = useAuthStore();
  const { colors } = useTheme();
  // Тестовый оранжевый акцент (как на референсе)
  const accent = '#F28C00';
  const queryClient = useQueryClient();
  const isMod = user?.role === 'owner' || user?.role === 'moderator';

  const messages = useChatStore((s) => s.messages[GROUP_CHAT_ID] ?? []);
  const { setMessages, prependMessages, addMessage, updateReactions } = useChatStore();
  const typingUsers = useChatStore((s) =>
    s.typingUsers.filter(
      (t) => t.chatId === GROUP_CHAT_ID && t.userId !== user?.id && t.expiresAt > Date.now()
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
    let currentMsgs = useChatStore.getState().messages[GROUP_CHAT_ID] ?? [];
    let more = hasMore;
    while (more) {
      const oldest = currentMsgs[0];
      if (!oldest) break;
      try {
        const result = await getMessages(GROUP_CHAT_ID, 50, oldest.id);
        prependMessages(GROUP_CHAT_ID, result.messages);
        more = result.hasMore;
        setHasMore(result.hasMore);
        if (result.messages.some((m) => m.id === msgId)) return;
        currentMsgs = useChatStore.getState().messages[GROUP_CHAT_ID] ?? [];
      } catch {
        break;
      }
    }
    jumpTargetRef.current = null;
    setJumpLoading(false);
  }, [displayMessages, hasMore, prependMessages]);

  useWebSocket();

  const { isLoading, error } = useQuery({
    queryKey: ['messages', GROUP_CHAT_ID, 'initial'],
    queryFn: async () => {
      const result = await getMessages(GROUP_CHAT_ID, 50);
      setMessages(GROUP_CHAT_ID, result.messages);
      setHasMore(result.hasMore);
      return result;
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const { data: onlineCount } = useQuery({
    queryKey: ['online'],
    queryFn: getOnlineCount,
    refetchInterval: 30000,
  });

  const { data: allUsers } = useQuery({
    queryKey: ['users'],
    queryFn: getUsers,
    staleTime: 60000,
  });
  const memberCount = allUsers?.length ?? 0;

  const { data: pinnedMessage } = useQuery({
    queryKey: ['pinned', GROUP_CHAT_ID],
    queryFn: () => getPinnedMessage(GROUP_CHAT_ID),
    staleTime: 60_000,
  });

  const clearUnread = useCallback(() => {
    queryClient.setQueryData<Record<string, number>>(['unread'], (old) => {
      if (!old) return old;
      const updated = { ...old };
      delete updated[GROUP_CHAT_ID];
      return updated;
    });
    markRead(GROUP_CHAT_ID)
      .then(() => queryClient.invalidateQueries({ queryKey: ['unread'] }))
      .catch(() => {});
  }, [queryClient]);

  useEffect(() => {
    clearUnread();
  }, [clearUnread]);

  useFocusEffect(
    useCallback(() => {
      clearUnread();
    }, [clearUnread])
  );

  // Перечитываем при новых сообщениях + при выходе из чата
  useEffect(() => {
    if (messages.length === 0) return;
    clearUnread();
    return () => {
      clearUnread();
    };
  }, [messages.length, clearUnread]);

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
        chatId: GROUP_CHAT_ID,
        content,
        type,
        replyToId: replyTo?.id ?? null,
      }),
    onSuccess: (newMsg) => {
      if (newMsg?.id) addMessage(newMsg);
      setReplyTo(null);
      if (newMsg?.type === 'image') {
        requestAnimationFrame(() =>
          flatListRef.current?.scrollToOffset({ offset: 0, animated: false }),
        );
      } else {
        setTimeout(() => flatListRef.current?.scrollToOffset({ offset: 0, animated: true }), 100);
      }
    },
    onError: () => {
      Alert.alert('Ошибка', 'Не удалось отправить сообщение');
    },
  });

  const editMutation = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      editMessage(id, content),
    onSuccess: (updatedMsg) => {
      useChatStore.getState().updateMessage(updatedMsg.id, GROUP_CHAT_ID, {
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
      useChatStore.getState().deleteMessage(messageId, GROUP_CHAT_ID);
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
      // Unpin current pinned message first
      if (pinnedMessage && pinnedMessage.id !== messageId) {
        await unpinMessage(pinnedMessage.id).catch(() => {});
      }
      await pinMessage(messageId);
      await queryClient.invalidateQueries({ queryKey: ['pinned', GROUP_CHAT_ID] });
      await queryClient.refetchQueries({ queryKey: ['pinned', GROUP_CHAT_ID] });
    } catch (e: any) {
      const msg = e?.response?.data?.error ?? e?.message ?? 'Не удалось закрепить сообщение';
      Alert.alert('Ошибка', String(msg));
    }
  };

  const handleForward = (msg: Message) => {
    setForwardMessage(msg);
  };

  const handleForwardToChat = async (chat: { id: string; type: string; name: string | null; participants: any[] }, comment?: string) => {
    if (!forwardMessage) return;
    const senderName = `${forwardMessage.sender?.firstName ?? ''} ${forwardMessage.sender?.lastName ?? ''}`.trim();
    const fwdContent = encodeForward(
      senderName,
      forwardMessage.type === 'image' ? forwardMessage.content : forwardMessage.content,
      forwardMessage.type === 'image' ? 'image' : 'text',
    );
    const sendForward = async () => {
      const m1 = await sendMessage({ chatId: chat.id, content: fwdContent, type: 'text' });
      if (m1?.id) addMessage(m1);
      if (comment) {
        const m2 = await sendMessage({ chatId: chat.id, content: comment, type: 'text' });
        if (m2?.id) addMessage(m2);
      }
    };
    try {
      const isCurrentChat = chat.id === GROUP_CHAT_ID;

      if (!isCurrentChat) {
        // Закрываем modal сразу, иначе она может перекрывать новый экран.
        setForwardMessage(null);
        const payload = { content: fwdContent, comment: comment?.trim() || undefined, nonce: `${Date.now()}-${Math.random()}` };
        if (chat.type === 'group') {
          navigation.reset({
            index: 1,
            routes: [
              { name: 'MainTabs' as never },
              {
                name: 'GroupCustomChat' as never,
                params: {
                  ...groupCustomScreenParamsFromChat(chat),
                  instantOpen: true,
                  forwardPayload: payload,
                } as never,
              },
            ],
          });
        } else {
          navigation.reset({
            index: 1,
            routes: [
              { name: 'MainTabs' as never },
              {
                name: 'DMChat' as never,
                params: {
                  ...dmScreenParamsFromChat(chat, user?.id),
                  instantOpen: true,
                  forwardPayload: payload,
                } as never,
              },
            ],
          });
        }
        return;
      }

      await sendForward();

      if (isCurrentChat) {
        setForwardMessage(null);
        requestAnimationFrame(() =>
          flatListRef.current?.scrollToOffset({ offset: 0, animated: false }),
        );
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
      const result = await getMessages(GROUP_CHAT_ID, 50, oldest.id);
      prependMessages(GROUP_CHAT_ID, result.messages);
      setHasMore(result.hasMore);
    } catch {}
    setLoadingMore(false);
  };

  const handleTyping = () => {
    sendWsMessage({ type: 'typing:start', payload: { chatId: GROUP_CHAT_ID } });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      sendWsMessage({ type: 'typing:stop', payload: { chatId: GROUP_CHAT_ID } });
    }, 3000);
  };

  const scrollToPinnedMessage = () => {
    if (!pinnedMessage) return;
    const idx = displayMessages.findIndex((m) => m.id === pinnedMessage.id);
    if (idx >= 0) {
      flatListRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.5 });
    }
  };

  const scrollToBottom = () => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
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
          onAvatarPress={(uid) => navigation.navigate('UserProfile', { userId: uid, chatId: GROUP_CHAT_ID, chatType: 'group' })}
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

  if (isLoading && messages.length === 0) {
    return (
      <View style={[styles.skeletonContainer, { backgroundColor: colors.bg }]}>
        {[false, true, false, false, true].map((isOwn, i) => (
          <MessageSkeleton key={i} isOwn={isOwn} />
        ))}
      </View>
    );
  }

  if (error && messages.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <Text style={[styles.errorText, { color: colors.error }]}>Ошибка загрузки чата</Text>
        <TouchableOpacity
          style={[styles.retryButton, { backgroundColor: colors.honey }]}
          onPress={() => queryClient.invalidateQueries({ queryKey: ['messages', GROUP_CHAT_ID] })}
        >
          <Text style={styles.retryText}>Повторить</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]} edges={[]}>
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior="padding"
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 100}
    >
      <View style={[styles.onlineBar, { backgroundColor: colors.honeyLight, borderBottomColor: colors.border }]}>
        {memberCount > 0 && (
          <Text style={[styles.onlineText, { color: colors.textMuted }]}>
            {memberCount} участников
          </Text>
        )}
        {onlineCount != null && onlineCount > 0 && (
          <>
            {memberCount > 0 ? <Text style={[styles.onlineText, { color: colors.textMuted }]}>, </Text> : null}
            <View style={[styles.onlineDot, { backgroundColor: accent }]} />
            <Text style={[styles.onlineText, { color: accent }]}>
              {onlineCount} в сети
            </Text>
          </>
        )}
        <View style={{ flex: 1 }} />
        <TouchableOpacity
          onPress={() => setShowSearch(true)}
          style={{ padding: 8 }}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="search" size={26} color={accent} />
        </TouchableOpacity>
      </View>

      <OwnerBanner />

      {pinnedMessage && (
        <TouchableOpacity
          style={[styles.pinnedBar, { backgroundColor: colors.honeyLight, borderBottomColor: colors.border }]}
          onPress={scrollToPinnedMessage}
          activeOpacity={0.7}
        >
          <Ionicons name="pin" size={18} color={accent} style={styles.pinIcon} />
          <View style={styles.pinnedContent}>
            <Text style={[styles.pinnedLabel, { color: accent }]}>Закреплено</Text>
            {pinnedMessage.type === 'image' ? (
              <View style={styles.pinnedImageRow}>
                <ImageMicroPreview uri={parseImageContent(pinnedMessage.content).url} size={34} borderRadius={6} />
                <Text style={[styles.pinnedText, styles.pinnedTextFlex, { color: colors.textMuted }]} numberOfLines={1}>
                  {parseImageContent(pinnedMessage.content).caption?.trim() || 'Фото'}
                </Text>
              </View>
            ) : (
              <Text style={[styles.pinnedText, { color: colors.textMuted }]} numberOfLines={1}>
                {pinnedMessage.content}
              </Text>
            )}
          </View>
          {isMod && (
            <TouchableOpacity
              onPress={async () => {
                try {
                  await unpinMessage(pinnedMessage.id);
                  await queryClient.invalidateQueries({ queryKey: ['pinned', GROUP_CHAT_ID] });
                } catch {}
              }}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              style={{ padding: 4 }}
            >
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
          {!isMod && <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />}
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
              <Text style={styles.emptyEmoji}>🐝</Text>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>Чат пока пустой</Text>
              <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
                Будьте первым — напишите что-нибудь!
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
            {`✍️ ${typingUsers.length === 1 ? 'кто-то печатает' : `${typingUsers.length} человека печатают`}...`}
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
        chatId={GROUP_CHAT_ID}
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
        forwardMessage={forwardMessage}
        excludeChatId={GROUP_CHAT_ID}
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
  retryButton: { paddingHorizontal: 24, paddingVertical: 10, borderRadius: 20 },
  retryText: { color: '#fff', fontWeight: '600' },
  onlineBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 4, borderBottomWidth: 1 },
  onlineDot: { width: 6, height: 6, borderRadius: 3, marginRight: 5 },
  onlineText: { fontSize: 11, fontWeight: '600' },
  pinnedBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1 },
  pinIcon: { marginRight: 5 },
  pinnedContent: { flex: 1 },
  pinnedLabel: { fontSize: 11, fontWeight: '700' },
  pinnedText: { fontSize: 12, marginTop: 1 },
  pinnedImageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
    minWidth: 0,
  },
  pinnedTextFlex: { flex: 1, minWidth: 0 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60, paddingHorizontal: 32 },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '600', marginBottom: 8 },
  emptySubtitle: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  loadMoreIndicator: { paddingVertical: 16, alignItems: 'center' },
  typingIndicator: { paddingHorizontal: 16, paddingVertical: 8, borderTopWidth: 1 },
  typingText: { fontSize: 13, fontStyle: 'italic' },
  dateSeparator: { alignItems: 'center', marginVertical: 6 },
  dateSeparatorText: { fontSize: 12, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' },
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

export default GroupChatScreen;
