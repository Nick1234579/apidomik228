import React, { useState, useMemo, useEffect } from 'react';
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
}

const ForwardChatPicker: React.FC<ForwardChatPickerProps> = ({ visible, onClose, onSelect, forwardMessage }) => {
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

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return chats;
    return chats.filter((c) => c.name?.toLowerCase().includes(q));
  }, [chats, search]);

  const getOther = (chat: Chat) =>
    chat.participants.find((p) => p.id !== user?.id) ?? chat.participants[0];

  const handleConfirm = () => {
    if (!selectedChat) return;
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

  // Компактная полоса превью пересылки (как reply-bar в TG)
  const renderForwardPreview = () => {
    if (!forwardMessage) return null;
    const senderName = `${forwardMessage.sender?.firstName ?? ''} ${forwardMessage.sender?.lastName ?? ''}`.trim() || 'Пользователь';
    const isImage = forwardMessage.type === 'image';
    const parsed = isImage ? parseImageContent(forwardMessage.content) : null;
    const previewText = isImage
      ? (parsed?.caption || 'Фото')
      : forwardMessage.content;

    return (
      <View style={[styles.forwardBar, { backgroundColor: colors.honeyLight }]}>
        <View style={[styles.forwardBarLine, { backgroundColor: colors.honey }]} />
        {isImage && parsed?.url && (
          <Image
            source={{ uri: parsed.url }}
            style={styles.forwardBarThumb}
            cachePolicy="memory"
          />
        )}
        <View style={styles.forwardBarInfo}>
          <Text style={[styles.forwardBarTitle, { color: colors.honey }]} numberOfLines={1}>
            Переслано от {senderName}
          </Text>
          <Text style={[styles.forwardBarText, { color: colors.textMuted }]} numberOfLines={1}>
            {previewText}
          </Text>
        </View>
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
              <TouchableOpacity onPress={() => setSelectedChat(null)} style={styles.closeBtn}>
                <Ionicons name="chevron-back" size={24} color={colors.honey} />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <Text style={{ color: colors.textMuted, fontSize: 17 }}>Отмена</Text>
              </TouchableOpacity>
            )}
            <Text style={[styles.headerTitle, { color: colors.text }]}>
              {selectedChat ? selectedChat.name : 'Переслать'}
            </Text>
            <View style={{ width: 60 }} />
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
                      {search ? 'Чаты не найдены' : 'Нет доступных чатов'}
                    </Text>
                  }
                />
              )}
            </>
          )}

          {/* Шаг 2: пустая область + превью-бар + поле ввода (как в TG) */}
          {selectedChat && (
            <View style={{ flex: 1 }}>
              <View style={styles.step2Spacer}>
                <Text style={[styles.commentHint, { color: colors.textMuted }]}>
                  Можно добавить сообщение перед пересылкой
                </Text>
              </View>

              {/* Превью-бар прямо над инпутом */}
              {renderForwardPreview()}

              <View style={[styles.commentBar, { backgroundColor: colors.bg, borderTopColor: colors.border, paddingBottom: insets.bottom > 0 ? insets.bottom : 12 }]}>
                <View style={[styles.commentInputBox, { backgroundColor: colors.bgInput, borderColor: colors.border }]}>
                  <TextInput
                    style={[styles.commentInput, { color: colors.text }]}
                    placeholder="Добавить сообщение..."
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
                >
                  <Ionicons name="send" size={20} color="#fff" />
                </TouchableOpacity>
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
  headerTitle: { fontSize: 17, fontWeight: '700' },
  closeBtn: { width: 60 },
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
  step2Spacer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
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
  commentHint: {
    fontSize: 14,
    textAlign: 'center',
  },
  commentBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    gap: 8,
  },
  commentInputBox: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    minHeight: 40,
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
