import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  Modal,
  Image,
  SafeAreaView,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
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
  markRead,
  reactToMessage,
} from '../api/messages';
import type { Message } from '../api/messages';
import { getOnlineCount } from '../api/users';
import { useAuthStore } from '../stores/authStore';
import { useWebSocket } from '../hooks/useWebSocket';
import { sendWsMessage } from '../hooks/useWebSocket';
import MessageBubble from '../components/MessageBubble';
import MessageInput, { type MessageInputHandle } from '../components/MessageInput';
import { MessageSkeleton } from '../components/SkeletonLoader';
import { useTheme } from '../theme/useTheme';
import { GROUP_CHAT_ID } from '../config';

dayjs.locale('ru');

const GroupChatScreen: React.FC = () => {
  const { user } = useAuthStore();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const flatListRef = useRef<FlatList>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [typingUsers, setTypingUsers] = useState<Set<string>>(new Set());
  const inputRef = useRef<MessageInputHandle>(null);
  const shouldScrollToEnd = useRef(true);

  const { isLoading, error } = useQuery({
    queryKey: ['messages', GROUP_CHAT_ID, 'initial'],
    queryFn: async () => {
      const result = await getMessages(GROUP_CHAT_ID, 50);
      setMessages(result.messages.slice().reverse());
      setHasMore(result.hasMore);
      shouldScrollToEnd.current = true;
      return result;
    },
    staleTime: 0,
    refetchOnWindowFocus: false,
  });

  // Онлайн-счётчик
  const { data: onlineCount } = useQuery({
    queryKey: ['online'],
    queryFn: getOnlineCount,
    refetchInterval: 30000,
  });

  // Закреплённое сообщение
  const { data: pinnedMessage } = useQuery({
    queryKey: ['pinned', GROUP_CHAT_ID],
    queryFn: () => getPinnedMessage(GROUP_CHAT_ID),
    staleTime: 60000,
  });

  // Помечаем прочитанным при открытии
  useEffect(() => {
    markRead(GROUP_CHAT_ID).catch(() => {});
  }, []);

  // WebSocket обработчик
  useWebSocket(useCallback((event) => {
    if (event.type === 'message:new') {
      const newMsg = event.payload as Message;
      if (newMsg.chatId !== GROUP_CHAT_ID) return;
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === newMsg.id);
        if (exists) return prev;
        return [...prev, newMsg];
      });
      shouldScrollToEnd.current = true;
      setTypingUsers((prev) => {
        const next = new Set(prev);
        next.delete(newMsg.senderId);
        return next;
      });
    }

    if (event.type === 'message:edit') {
      const updatedMsg = event.payload as Message;
      if (updatedMsg.chatId !== GROUP_CHAT_ID) return;
      setMessages((prev) =>
        prev.map((m) => (m.id === updatedMsg.id ? updatedMsg : m))
      );
    }

    if (event.type === 'typing:start') {
      const payload = event.payload as { userId: string; chatId: string };
      if (payload.chatId !== GROUP_CHAT_ID || payload.userId === user?.id) return;
      setTypingUsers((prev) => new Set([...prev, payload.userId]));
    }

    if (event.type === 'typing:stop') {
      const payload = event.payload as { userId: string; chatId: string };
      if (payload.chatId !== GROUP_CHAT_ID) return;
      setTypingUsers((prev) => {
        const next = new Set(prev);
        next.delete(payload.userId);
        return next;
      });
    }
  }, [user?.id]));

  const sendMutation = useMutation({
    mutationFn: ({ content, type }: { content: string; type: 'text' | 'image' }) =>
      sendMessage({
        chatId: GROUP_CHAT_ID,
        content,
        type,
        replyToId: replyTo?.id ?? null,
      }),
    onSuccess: (newMsg) => {
      if (newMsg?.id) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === newMsg.id)) return prev;
          return [...prev, newMsg];
        });
      }
      setReplyTo(null);
      shouldScrollToEnd.current = true;
    },
    onError: (err) => {
      console.log('Send error:', JSON.stringify(err, null, 2));
      Alert.alert('Ошибка', 'Не удалось отправить сообщение');
    },
  });

  const editMutation = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      editMessage(id, content),
    onSuccess: (updatedMsg) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === updatedMsg.id ? updatedMsg : m))
      );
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
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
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
      await reactToMessage(messageId, emoji);
    } catch {
      // Игнорируем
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
      const result = await getMessages(GROUP_CHAT_ID, 50, oldest.id);
      const reversed = result.messages.slice().reverse();
      setMessages((prev) => [...reversed, ...prev]);
      setHasMore(result.hasMore);
    } catch {
      // Игнорируем
    } finally {
      setLoadingMore(false);
    }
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
    const idx = messages.findIndex((m) => m.id === pinnedMessage.id);
    if (idx >= 0) {
      flatListRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.5 });
    }
  };

  const renderItem = ({ item, index }: { item: Message; index: number }) => {
    const prev = messages[index - 1];
    const showDate =
      !prev || !dayjs(item.createdAt).isSame(dayjs(prev.createdAt), 'day');
    return (
      <View key={item.id}>
        {showDate && (
          <View style={styles.dateSeparator}>
            <Text style={[styles.dateSeparatorText, { color: colors.textMuted, backgroundColor: colors.bgPanel }]}>
              {dayjs(item.createdAt).format('D MMMM YYYY')}
            </Text>
          </View>
        )}
        <MessageBubble
          message={item}
          currentUser={user!}
          onReply={setReplyTo}
          onEdit={handleEditMessage}
          onDelete={(id) => deleteMutation.mutate(id)}
          onImagePress={setFullscreenImage}
          onReact={handleReact}
          onForward={handleForward}
        />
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
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      {/* Онлайн-счётчик */}
      {onlineCount != null && onlineCount > 0 && (
        <View style={[styles.onlineBar, { backgroundColor: colors.honeyLight, borderBottomColor: colors.border }]}>
          <View style={styles.onlineDot} />
          <Text style={[styles.onlineText, { color: colors.honey }]}>
            {`🟢 ${onlineCount} онлайн`}
          </Text>
        </View>
      )}

      {/* Закреплённое сообщение */}
      {pinnedMessage && (
        <TouchableOpacity
          style={[styles.pinnedBar, { backgroundColor: colors.honeyLight, borderBottomColor: colors.border }]}
          onPress={scrollToPinnedMessage}
          activeOpacity={0.7}
        >
          <Ionicons name="pin" size={14} color={colors.honey} style={styles.pinIcon} />
          <View style={styles.pinnedContent}>
            <Text style={[styles.pinnedLabel, { color: colors.honey }]}>Закреплено</Text>
            <Text style={[styles.pinnedText, { color: colors.textMuted }]} numberOfLines={1}>
              {pinnedMessage.type === 'image' ? '🖼 Изображение' : pinnedMessage.content}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
        </TouchableOpacity>
      )}

      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        windowSize={11}
        maxToRenderPerBatch={15}
        removeClippedSubviews={Platform.OS === 'android'}
        contentContainerStyle={[
          styles.list,
          messages.length === 0 && styles.listEmpty,
        ]}
        ListHeaderComponent={
          hasMore ? (
            <TouchableOpacity
              style={styles.loadMoreIndicator}
              onPress={handleLoadMore}
              disabled={loadingMore}
            >
              {loadingMore ? (
                <ActivityIndicator color={colors.honey} size="small" />
              ) : (
                <Text style={{ color: colors.honey, fontSize: 13, fontWeight: '600' }}>
                  Загрузить ещё ↑
                </Text>
              )}
            </TouchableOpacity>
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
        onContentSizeChange={() => {
          if (shouldScrollToEnd.current && messages.length > 0) {
            flatListRef.current?.scrollToEnd({ animated: false });
            shouldScrollToEnd.current = false;
          }
        }}
        onScrollToIndexFailed={() => {}}
      />

      {/* Индикатор набора текста */}
      {typingUsers.size > 0 && (
        <View style={[styles.typingIndicator, { backgroundColor: colors.bg, borderTopColor: colors.border }]}>
          <Text style={[styles.typingText, { color: colors.textMuted }]}>
            {`✍️ ${typingUsers.size === 1 ? 'кто-то печатает' : `${typingUsers.size} человека печатают`}...`}
          </Text>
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

      {/* Полноэкранный просмотр изображений */}
      <Modal
        visible={!!fullscreenImage}
        transparent
        onRequestClose={() => setFullscreenImage(null)}
      >
        <View style={styles.imageModal}>
          <TouchableOpacity
            style={styles.imageModalClose}
            onPress={() => setFullscreenImage(null)}
          >
            <Ionicons name="close" size={28} color="#fff" />
          </TouchableOpacity>
          {fullscreenImage && (
            <Image
              source={{ uri: fullscreenImage }}
              style={styles.fullscreenImage}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  skeletonContainer: {
    flex: 1,
    paddingTop: 16,
  },
  list: {
    paddingVertical: 8,
  },
  listEmpty: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    fontSize: 16,
    marginBottom: 12,
  },
  retryButton: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryText: {
    color: '#fff',
    fontWeight: '600',
  },
  onlineBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#4CAF50',
    marginRight: 6,
  },
  onlineText: {
    fontSize: 12,
    fontWeight: '600',
  },
  pinnedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  pinIcon: {
    marginRight: 6,
  },
  pinnedContent: {
    flex: 1,
  },
  pinnedLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  pinnedText: {
    fontSize: 12,
    marginTop: 1,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 32,
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  loadMoreIndicator: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  typingIndicator: {
    paddingHorizontal: 16,
    paddingVertical: 5,
    borderTopWidth: 1,
  },
  typingText: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  dateSeparator: {
    alignItems: 'center',
    marginVertical: 8,
  },
  dateSeparatorText: {
    fontSize: 12,
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 12,
    overflow: 'hidden',
  },
  imageModal: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageModalClose: {
    position: 'absolute',
    top: 50,
    right: 16,
    zIndex: 10,
    padding: 8,
  },
  fullscreenImage: {
    width: '100%',
    height: '80%',
  },
});

export default GroupChatScreen;
