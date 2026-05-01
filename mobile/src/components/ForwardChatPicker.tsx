import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Modal,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { getChats, type Chat } from '../api/chats';
import { useAuthStore } from '../stores/authStore';
import Avatar from './Avatar';
import { useTheme } from '../theme/useTheme';

interface ForwardChatPickerProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (chat: Chat) => void;
}

const ForwardChatPicker: React.FC<ForwardChatPickerProps> = ({ visible, onClose, onSelect }) => {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');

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

  const renderChat = ({ item }: { item: Chat }) => {
    const isGroup = item.type === 'group';
    const other = isGroup ? null : getOther(item);

    return (
      <TouchableOpacity
        style={[styles.chatRow, { borderBottomColor: colors.border }]}
        onPress={() => {
          setSearch('');
          onSelect(item);
        }}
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

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Text style={{ color: colors.textMuted, fontSize: 17 }}>Отмена</Text>
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Переслать</Text>
          <View style={{ width: 60 }} />
        </View>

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
      </View>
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
});

export default React.memo(ForwardChatPicker);
