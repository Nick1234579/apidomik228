import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Modal,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Keyboard,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { getChats, type Chat } from '../api/chats';
import { useAuthStore } from '../stores/authStore';
import Avatar from './Avatar';
import { useTheme } from '../theme/useTheme';
import type { Message } from '../api/messages';
import { parseImageContent } from '../utils/imageCaption';

interface ForwardChatPickerProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (chat: Chat, comment?: string) => void;
  forwardMessage?: Message | null;
  /** Не показывать этот чат в списке (обычно текущий открытый чат) */
  excludeChatId?: string;
}

const ForwardChatPicker: React.FC<ForwardChatPickerProps> = ({
  visible,
  onClose,
  onSelect,
  forwardMessage,
  excludeChatId,
}) => {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const [comment, setComment] = useState('');

  // Сбрасываем состояние при закрытии
  useEffect(() => {
    if (!visible) {
      setSearch('');
      setSelectedChat(null);
      setComment('');
    }
  }, [visible]);

  const { data: chats = [], isLoading } = useQuery({
    queryKey: ['chats'],
    queryFn: getChats,
    enabled: visible,
  });

  const chatsFiltered = useMemo(
    () => (excludeChatId ? chats.filter((c) => c.id !== excludeChatId) : chats),
    [chats, excludeChatId],
  );

  const getOther = useCallback(
    (chat: Chat) => chat.participants.find((p) => p.id !== user?.id) ?? chat.participants[0],
    [user?.id],
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = !q
      ? [...chatsFiltered]
      : chatsFiltered.filter((c) => {
          if (c.name?.toLowerCase().includes(q)) return true;
          if (c.type !== 'group') {
            const other = getOther(c);
            const peer = `${other?.firstName ?? ''} ${other?.lastName ?? ''}`.toLowerCase();
            if (peer.includes(q)) return true;
          }
          return false;
        });

    list.sort((a, b) => {
      const ag = a.type === 'group' ? 0 : 1;
      const bg = b.type === 'group' ? 0 : 1;
      if (ag !== bg) return ag - bg;
      return (a.name ?? '').localeCompare(b.name ?? '', 'ru', { sensitivity: 'base' });
    });
    return list;
  }, [chatsFiltered, search, getOther]);

  const handleConfirm = () => {
    if (!selectedChat) return;
    Keyboard.dismiss();
    onSelect(selectedChat, comment.trim() || undefined);
  };

  const renderChat = ({ item }: { item: Chat }) => {
    const isGroup = item.type === 'group';
    const other = isGroup ? null : getOther(item);

    return (
      <TouchableOpacity
        style={[styles.chatRow, { borderBottomColor: colors.border }]}
        onPress={() => setSelectedChat(item)}
        activeOpacity={0.7}
      >
        {isGroup ? (
          item.avatarUrl ? (
            <Avatar
              uri={item.avatarUrl}
              firstName={item.name?.charAt(0)}
              lastName=""
              size={46}
            />
          ) : (
            <View style={[styles.groupIcon, { backgroundColor: colors.honeyLight }]}>
              <Ionicons name="people" size={24} color={colors.honey} />
            </View>
          )
        ) : (
          <Avatar
            uri={other?.avatarUrl}
            firstName={other?.firstName}
            lastName={other?.lastName}
            size={46}
          />
        )}
        <View style={styles.chatInfo}>
          <Text style={[styles.chatName, { color: colors.text }]} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={[styles.chatType, { color: colors.textMuted }]}>
            {isGroup ? 'Группа' : 'Личные сообщения'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </TouchableOpacity>
    );
  };

  const forwardPreviewModel = () => {
    if (!forwardMessage) return null;
    const senderName =
      `${forwardMessage.sender?.firstName ?? ''} ${forwardMessage.sender?.lastName ?? ''}`.trim() || 'Пользователь';
    const isImage = forwardMessage.type === 'image';
    const parsed = isImage ? parseImageContent(forwardMessage.content) : null;
    const previewText = isImage ? (parsed?.caption || 'Фото') : forwardMessage.content;
    return { senderName, isImage, parsed, previewText };
  };

  /** Компактная полоса над полем ввода */
  const renderForwardPreview = () => {
    const m = forwardPreviewModel();
    if (!m) return null;
    const { senderName, isImage, parsed, previewText } = m;
    return (
      <View style={[styles.forwardBar, { backgroundColor: colors.honeyLight }]}>
        <View style={[styles.forwardBarLine, { backgroundColor: colors.honey }]} />
        {isImage && parsed?.url && (
          <Image source={{ uri: parsed.url }} style={styles.forwardBarThumb} cachePolicy="memory" />
        )}
        <View style={styles.forwardBarInfo}>
          <Text style={[styles.forwardBarTitle, { color: colors.honey }]} numberOfLines={1}>
            От {senderName}
          </Text>
          <Text style={[styles.forwardBarText, { color: colors.textMuted }]} numberOfLines={2}>
            {previewText}
          </Text>
        </View>
      </View>
    );
  };

  /** Крупное превью в центре шага 2 */
  const renderForwardPreviewLarge = () => {
    const m = forwardPreviewModel();
    if (!m) return null;
    const { senderName, isImage, parsed, previewText } = m;
    return (
      <View style={[styles.forwardCard, { backgroundColor: colors.bgPanel, borderColor: colors.border }]}>
        <Text style={[styles.forwardCardLabel, { color: colors.honey }]}>Пересылаемое</Text>
        {isImage && parsed?.url ? (
          <Image
            source={{ uri: parsed.url }}
            style={styles.forwardCardImage}
            cachePolicy="memory"
            contentFit="cover"
          />
        ) : null}
        <Text style={[styles.forwardCardFrom, { color: colors.text }]} numberOfLines={1}>
          {senderName}
        </Text>
        <Text style={[styles.forwardCardBody, { color: colors.textMuted }]} numberOfLines={isImage ? 3 : 8}>
          {isImage ? (parsed?.caption ? previewText : 'Изображение') : previewText}
        </Text>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="none" presentationStyle="fullScreen" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: colors.bg }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.container, { paddingTop: insets.top }]}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            {selectedChat ? (
              <TouchableOpacity onPress={() => setSelectedChat(null)} style={styles.headerSide}>
                <Ionicons name="chevron-back" size={24} color={colors.honey} />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity onPress={onClose} style={styles.headerSide} hitSlop={{ top: 12, bottom: 12, right: 8 }}>
                <Text style={[styles.cancelText, { color: colors.textMuted }]} numberOfLines={1}>
                  Отмена
                </Text>
              </TouchableOpacity>
            )}
            <View style={styles.headerTitleBlock}>
              <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
                {selectedChat ? 'Комментарий' : 'Переслать'}
              </Text>
              {selectedChat ? (
                <Text style={[styles.headerSubtitle, { color: colors.textMuted }]} numberOfLines={1}>
                  в {selectedChat.name}
                </Text>
              ) : null}
            </View>
            <View style={styles.headerSide} />
          </View>

          {/* Шаг 1: выбор чата */}
          {!selectedChat && (
            <>
              <View style={[styles.searchBox, { backgroundColor: colors.bgPanel, borderBottomColor: colors.border }]}>
                <Ionicons name="search" size={18} color={colors.textMuted} />
                <TextInput
                  style={[styles.searchInput, { color: colors.text }]}
                  placeholder="Поиск чата..."
                  placeholderTextColor={colors.textMuted}
                  value={search}
                  onChangeText={setSearch}
                  autoCorrect={false}
                />
                {search.length > 0 && (
                  <TouchableOpacity onPress={() => setSearch('')}>
                    <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                )}
              </View>

              {isLoading ? (
                <View style={styles.loading}>
                  <ActivityIndicator color={colors.honey} />
                </View>
              ) : (
                <FlatList
                  data={filtered}
                  keyExtractor={(item) => item.id}
                  renderItem={renderChat}
                  keyboardShouldPersistTaps="handled"
                  ListEmptyComponent={
                    <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                      {search ? 'Чаты не найдены' : excludeChatId ? 'Нет других чатов для пересылки' : 'Нет доступных чатов'}
                    </Text>
                  }
                />
              )}
            </>
          )}

          {/* Шаг 2: пустая область + превью-бар + поле ввода (как в TG) */}
          {selectedChat && (
            <View style={{ flex: 1 }}>
              <TouchableOpacity
                activeOpacity={1}
                style={styles.step2Body}
                onPress={() => Keyboard.dismiss()}
              >
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={styles.step2Scroll}
                  showsVerticalScrollIndicator={false}
                >
                  <View style={[styles.recipientRow, { borderColor: colors.border, backgroundColor: colors.bgPanel }]}>
                    {selectedChat.type === 'group' ? (
                      selectedChat.avatarUrl ? (
                        <Avatar
                          uri={selectedChat.avatarUrl}
                          firstName={selectedChat.name?.charAt(0)}
                          lastName=""
                          size={44}
                        />
                      ) : (
                        <View style={[styles.recipientGroupIcon, { backgroundColor: colors.honeyLight }]}>
                          <Ionicons name="people" size={22} color={colors.honey} />
                        </View>
                      )
                    ) : (
                      <Avatar
                        uri={getOther(selectedChat)?.avatarUrl}
                        firstName={getOther(selectedChat)?.firstName}
                        lastName={getOther(selectedChat)?.lastName}
                        size={44}
                      />
                    )}
                    <View style={styles.recipientText}>
                      <Text style={[styles.recipientTitle, { color: colors.text }]} numberOfLines={1}>
                        {selectedChat.name}
                      </Text>
                      <Text style={[styles.recipientHint, { color: colors.textMuted }]}>
                        {selectedChat.type === 'group' ? 'Группа' : 'Личные сообщения'}
                      </Text>
                    </View>
                  </View>
                  {renderForwardPreviewLarge()}
                </ScrollView>
              </TouchableOpacity>

              {renderForwardPreview()}

              <View
                style={[
                  styles.commentBar,
                  { backgroundColor: colors.bg, borderTopColor: colors.border, paddingBottom: insets.bottom > 0 ? insets.bottom : 12 },
                ]}
              >
                <Text style={[styles.commentHelper, { color: colors.textMuted }]}>
                  Стрелка отправит пересылку. Если нужен свой текст — напиши ниже, он уйдёт отдельным сообщением после пересылки.
                </Text>
                <View style={styles.commentRow}>
                  <View style={[styles.commentInputBox, { backgroundColor: colors.bgInput, borderColor: colors.border }]}>
                    <TextInput
                      style={[styles.commentInput, { color: colors.text }]}
                      placeholder="Комментарий (необязательно)…"
                      placeholderTextColor={colors.textMuted}
                      value={comment}
                      onChangeText={setComment}
                      multiline
                      maxLength={2000}
                    />
                  </View>
                  <TouchableOpacity
                    style={[styles.sendBtn, { backgroundColor: colors.honey }]}
                    onPress={handleConfirm}
                    activeOpacity={0.7}
                    accessibilityLabel="Переслать"
                  >
                    <Ionicons name="send" size={20} color="#fff" />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitleBlock: { flex: 1, alignItems: 'center', paddingHorizontal: 4, minWidth: 0 },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  headerSubtitle: { fontSize: 12, marginTop: 2, fontWeight: '500' },
  /** Одинаковая ширина слева/справа — заголовок по центру, «Отмена» не переносится */
  headerSide: {
    width: 88,
    justifyContent: 'center',
    minHeight: 44,
    paddingLeft: 4,
  },
  cancelText: { fontSize: 17, fontWeight: '500' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 4 },
  loading: { paddingVertical: 40, alignItems: 'center' },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  groupIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatInfo: { flex: 1 },
  chatName: { fontSize: 16, fontWeight: '500' },
  chatType: { fontSize: 13, marginTop: 2 },
  emptyText: { textAlign: 'center', paddingVertical: 40, fontSize: 15 },
  step2Body: { flex: 1 },
  step2Scroll: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, gap: 14 },
  recipientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  recipientGroupIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recipientText: { flex: 1, minWidth: 0 },
  recipientTitle: { fontSize: 16, fontWeight: '700' },
  recipientHint: { fontSize: 13, marginTop: 2 },
  forwardCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  forwardCardLabel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.3 },
  forwardCardImage: {
    alignSelf: 'stretch',
    height: 160,
    borderRadius: 10,
    backgroundColor: '#00000012',
  },
  forwardCardFrom: { fontSize: 15, fontWeight: '700' },
  forwardCardBody: { fontSize: 15, lineHeight: 20 },
  forwardBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
  },
  forwardBarLine: {
    width: 3,
    alignSelf: 'stretch',
    borderRadius: 2,
  },
  forwardBarThumb: {
    width: 38,
    height: 38,
    borderRadius: 6,
    backgroundColor: '#00000010',
  },
  forwardBarInfo: {
    flex: 1,
    minWidth: 0,
  },
  forwardBarTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  forwardBarText: {
    fontSize: 13,
    marginTop: 1,
  },
  commentBar: {
    paddingHorizontal: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  commentHelper: { fontSize: 12, lineHeight: 16, paddingHorizontal: 4 },
  commentRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  commentInputBox: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    minHeight: 44,
    maxHeight: 120,
  },
  commentInput: {
    fontSize: 16,
    lineHeight: 20,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default React.memo(ForwardChatPicker);
