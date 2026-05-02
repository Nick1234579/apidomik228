import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  SectionList,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  Alert,
  Animated,
  Modal,
  FlatList,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  InteractionManager,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Swipeable } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useFocusEffect, type CompositeNavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import dayjs from 'dayjs';
import 'dayjs/locale/ru';
import { getChats, leaveChat, deleteGroup, createGroup, dmScreenParamsFromChat, groupCustomScreenParamsFromChat } from '../api/chats';
import { getUsers } from '../api/users';
import { apiClient } from '../api/client';
import type { Chat } from '../api/chats';
import type { User } from '../api/auth';
import { useAuthStore } from '../stores/authStore';
import * as Notifications from 'expo-notifications';
import Avatar from '../components/Avatar';
import { ChatItemSkeleton } from '../components/SkeletonLoader';
import { useTheme } from '../theme/useTheme';
import { getErrorMessage } from '../api/client';
import { parseForward } from '../utils/forwardMessage';
import type { MainTabParamList, RootStackParamList } from '../navigation/AppNavigator';
import { COLORS } from '../config';

dayjs.locale('ru');

type Props = {
  navigation: CompositeNavigationProp<
    BottomTabNavigationProp<MainTabParamList, 'Chats'>,
    NativeStackNavigationProp<RootStackParamList>
  >;
};

const ChatsScreen: React.FC<Props> = ({ navigation }) => {
  const { user } = useAuthStore();
  const { colors } = useTheme();
  const [searchText, setSearchText] = useState('');
  const [showNewGroup, setShowNewGroup] = useState(false);
  const qc = useQueryClient();
  const swipeableRefs = useRef<Map<string, Swipeable>>(new Map());
  const isMod = user?.role === 'owner' || user?.role === 'moderator';

  // При фокусе на вкладке — принудительно обновить счётчики непрочитанных
  useFocusEffect(
    useCallback(() => {
      // Важно: при возврате жестом (iOS swipe-back) не триггерим
      // перерисовку списка во время анимации — иначе заметен "прыжок".
      const task = InteractionManager.runAfterInteractions(() => {
        qc.invalidateQueries({ queryKey: ['unread'] });
        qc.invalidateQueries({ queryKey: ['chats'] });
      });
      return () => task.cancel();
    }, [qc])
  );

  const { data: chats, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ['chats'],
    queryFn: getChats,
    refetchInterval: 30000,
  });

  // Непрочитанные по каждому чату
  const { data: unreadCounts = {} } = useQuery({
    queryKey: ['unread'],
    queryFn: () =>
      apiClient
        .get<{ ok: boolean; data: Record<string, number> }>('/api/messages/unread')
        .then((r) => r.data.data ?? {})
        .catch(() => ({} as Record<string, number>)),
    refetchInterval: 15000,
  });

  const getOtherParticipant = (chat: Chat) =>
    chat.participants.find((p) => p.id !== user?.id) ?? chat.participants[0];

  const allChats = chats ?? [];
  const groupChats = allChats.filter((c) => c.type === 'group');
  const directChats = allChats.filter((c) => c.type === 'direct');

  // Бейдж на иконке приложения = непрочитанные только в личке
  const dmUnreadTotal = directChats.reduce((sum, c) => sum + (unreadCounts[c.id] ?? 0), 0);

  useEffect(() => {
    Notifications.setBadgeCountAsync(dmUnreadTotal).catch(() => {});
  }, [dmUnreadTotal]);

  const filterChat = (chat: Chat) => {
    if (!searchText.trim()) return true;
    const q = searchText.toLowerCase();
    return (chat.name ?? '').toLowerCase().includes(q);
  };

  const filteredGroups = groupChats.filter(filterChat);
  const filteredDMs = directChats.filter(filterChat);

  const sections = [
    ...(filteredGroups.length > 0 ? [{ title: 'Группы', data: filteredGroups }] : []),
    ...(filteredDMs.length > 0 ? [{ title: 'Личные сообщения', data: filteredDMs }] : []),
  ];

  const handleDeleteChat = (chat: Chat) => {
    const isGroup = chat.type === 'group';
    const title = isGroup ? 'Удалить группу' : 'Удалить переписку';
    const msg = isGroup ? `Удалить группу «${chat.name}»?` : `Удалить переписку с ${chat.name}?`;

    Alert.alert(title, msg, [
      { text: 'Отмена', style: 'cancel', onPress: () => swipeableRefs.current.get(chat.id)?.close() },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          try {
            if (isGroup) {
              await deleteGroup(chat.id);
            } else {
              await leaveChat(chat.id);
            }
            qc.invalidateQueries({ queryKey: ['chats'] });
          } catch (err) {
            Alert.alert('Ошибка', getErrorMessage(err));
          }
        },
      },
    ]);
  };

  const renderRightActions = (chat: Chat) =>
    (_progress: Animated.AnimatedInterpolation<number>) => (
      <TouchableOpacity
        style={[styles.deleteAction, { backgroundColor: colors.error }]}
        onPress={() => handleDeleteChat(chat)}
      >
        <Ionicons name="trash-outline" size={22} color="#fff" />
        <Text style={styles.deleteActionText}>Удалить</Text>
      </TouchableOpacity>
    );

  const renderChat = ({ item }: { item: Chat }) => {
    const isGroup = item.type === 'group';
    const other = isGroup ? null : getOtherParticipant(item);
    const lastMsg = item.lastMessage;
    const unread = unreadCounts[item.id] ?? 0;
    const timeStr = lastMsg
      ? dayjs(lastMsg.createdAt).isSame(dayjs(), 'day')
        ? dayjs(lastMsg.createdAt).format('HH:mm')
        : dayjs(lastMsg.createdAt).isSame(dayjs(), 'week')
          ? dayjs(lastMsg.createdAt).format('dd')
          : dayjs(lastMsg.createdAt).format('D MMM')
      : '';

    const fwdInfo = lastMsg?.type === 'text' ? parseForward(lastMsg.content ?? '') : null;
    const preview = lastMsg
      ? lastMsg.type === 'image'
        ? lastMsg.content?.includes('sticker')
          ? '🐝 Стикер'
          : (() => {
              const cap = (lastMsg.content ?? '').split('⁣cap⁣')[1];
              return cap ? `🖼 ${cap}` : '🖼 Изображение';
            })()
        : fwdInfo
          ? fwdInfo.originalType === 'image'
            ? `↩ 🖼 Переслано от ${fwdInfo.from}`
            : `↩ ${fwdInfo.content}`
          : lastMsg.content
      : 'Нет сообщений';

    const handlePress = () => {
      if (isGroup) {
        navigation.navigate('GroupCustomChat', groupCustomScreenParamsFromChat(item));
      } else {
        navigation.navigate('DMChat', dmScreenParamsFromChat(item, user?.id));
      }
    };

    return (
      <Swipeable
        ref={(ref) => { if (ref) swipeableRefs.current.set(item.id, ref); }}
        renderRightActions={isMod || !isGroup ? renderRightActions(item) : undefined}
        overshootRight={false}
      >
        <TouchableOpacity
          style={[styles.chatItem, { backgroundColor: colors.bg, borderBottomColor: colors.border }]}
          onPress={handlePress}
          activeOpacity={0.7}
        >
          {isGroup ? (
            item.avatarUrl ? (
              <Avatar
                uri={item.avatarUrl}
                firstName={item.name?.charAt(0)}
                lastName=""
                size={56}
              />
            ) : (
              <View style={[styles.groupIcon, { backgroundColor: colors.honeyLight }]}>
                <Ionicons name="people" size={28} color={colors.honey} />
              </View>
            )
          ) : (
            <Avatar
              uri={other?.avatarUrl}
              firstName={other?.firstName}
              lastName={other?.lastName}
              size={56}
            />
          )}
          <View style={styles.chatInfo}>
            <View style={styles.chatHeader}>
              <Text style={[styles.chatName, { color: colors.text }]} numberOfLines={1}>
                {item.name}
              </Text>
              <View style={styles.chatHeaderRight}>
                <Text style={[styles.chatTime, { color: unread > 0 ? COLORS.primary : colors.textMuted }]}>{timeStr}</Text>
                {unread > 0 && (
                  <View style={[styles.unreadBadge, { backgroundColor: COLORS.primary }]}>
                    <Text style={styles.unreadBadgeText}>{unread > 99 ? '99+' : unread}</Text>
                  </View>
                )}
              </View>
            </View>
            <Text
              style={[styles.chatPreview, { color: unread > 0 ? colors.text : colors.textMuted, fontWeight: unread > 0 ? '600' : '400' }]}
              numberOfLines={1}
            >
              {preview}
            </Text>
          </View>
        </TouchableOpacity>
      </Swipeable>
    );
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        {[0, 1, 2, 3, 4].map((i) => <ChatItemSkeleton key={i} />)}
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <Text style={[styles.errorText, { color: colors.error }]}>Ошибка загрузки чатов</Text>
        <TouchableOpacity style={[styles.retryButton, { backgroundColor: colors.honey }]} onPress={() => refetch()}>
          <Text style={styles.retryText}>Повторить</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bgPanel }]}>
      <View style={[styles.searchContainer, { borderBottomColor: colors.border }]}>
        <View style={[styles.searchBar, { backgroundColor: colors.bgInput, borderColor: colors.border }]}>
          <Ionicons name="search" size={20} color={colors.textMuted} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Поиск чатов..."
            placeholderTextColor={colors.textMuted}
            value={searchText}
            onChangeText={setSearchText}
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
          {searchText.length > 0 && (
            <TouchableOpacity onPress={() => setSearchText('')} style={styles.searchClear}>
              <Ionicons name="close-circle" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity onPress={() => setShowNewGroup(true)} style={[styles.addBtn, { backgroundColor: '#F28C00' }]}>
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        renderItem={renderChat}
        contentContainerStyle={{ flexGrow: 1 }}
        renderSectionHeader={({ section: { title } }) => (
          <View style={[styles.sectionHeader, { backgroundColor: colors.bgPanel }]}>
            <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{title}</Text>
          </View>
        )}
        ListEmptyComponent={
          <View style={[styles.empty, { backgroundColor: colors.bg }]}>
            <Text style={{ fontSize: 48, marginBottom: 12 }}>{searchText ? '🔍' : '💬'}</Text>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {searchText ? 'Чаты не найдены' : 'Нет чатов'}
            </Text>
            {!searchText && (
              <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
                Откройте вкладку «Участники» и начните переписку
              </Text>
            )}
          </View>
        }
        stickySectionHeadersEnabled={false}
      />

      {/* Create Group Modal */}
      <CreateGroupModal
        visible={showNewGroup}
        onClose={() => setShowNewGroup(false)}
        onCreated={(chatId, name) => {
          setShowNewGroup(false);
          qc.invalidateQueries({ queryKey: ['chats'] });
          navigation.navigate('GroupCustomChat', { chatId, groupName: name });
        }}
      />
    </View>
  );
};

// ---- Create Group Modal ----

interface CreateGroupModalProps {
  visible: boolean;
  onClose: () => void;
  onCreated: (chatId: string, name: string) => void;
}

const CreateGroupModal: React.FC<CreateGroupModalProps> = ({ visible, onClose, onCreated }) => {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const [groupName, setGroupName] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: getUsers,
    enabled: visible,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const result = await createGroup(groupName.trim(), Array.from(selected));
      return result;
    },
    onSuccess: (data) => {
      onCreated(data.chatId, groupName.trim());
      setGroupName('');
      setSelected(new Set());
    },
    onError: (e: any) => {
      const msg = e?.response?.data?.error?.message ?? e?.response?.data?.error ?? e?.message ?? 'Не удалось создать группу';
      Alert.alert('Ошибка создания', String(msg));
    },
  });

  const toggleUser = (userId: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  const otherUsers = users.filter((u) => u.id !== user?.id && u.status === 'active');

  const renderUser = ({ item }: { item: User }) => {
    const isSelected = selected.has(item.id);
    return (
      <TouchableOpacity
        style={[styles.userRow, { borderBottomColor: colors.border }]}
        onPress={() => toggleUser(item.id)}
        activeOpacity={0.7}
      >
        <Avatar uri={item.avatarUrl} firstName={item.firstName} lastName={item.lastName} size={46} />
        <Text style={[styles.userName, { color: colors.text }]}>{item.firstName} {item.lastName}</Text>
        <Ionicons
          name={isSelected ? 'checkbox' : 'square-outline'}
          size={26}
          color={isSelected ? colors.honey : colors.textMuted}
        />
      </TouchableOpacity>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.modalContainer, { backgroundColor: colors.bg }]}>
        <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }} style={{ padding: 8 }}>
            <Text style={{ color: colors.textMuted, fontSize: 17 }}>Отмена</Text>
          </TouchableOpacity>
          <Text style={[styles.modalTitle, { color: colors.text }]}>Новая группа</Text>
          <TouchableOpacity
            onPress={() => {
              if (!groupName.trim()) {
                Alert.alert('Ошибка', 'Введите название группы');
                return;
              }
              if (selected.size === 0) {
                Alert.alert('Ошибка', 'Выберите хотя бы одного участника');
                return;
              }
              createMutation.mutate();
            }}
            hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
            style={{ padding: 8 }}
          >
            {createMutation.isPending ? (
              <ActivityIndicator color={colors.honey} size="small" />
            ) : (
              <Text style={{ color: groupName.trim() && selected.size > 0 ? colors.honey : colors.textMuted, fontSize: 17, fontWeight: '600' }}>
                Создать
              </Text>
            )}
          </TouchableOpacity>
        </View>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <TextInput
            style={[styles.groupNameInput, { backgroundColor: colors.bgInput, color: colors.text, borderColor: colors.border }]}
            placeholder="Название группы"
            placeholderTextColor={colors.textMuted}
            value={groupName}
            onChangeText={setGroupName}
            autoFocus
          />

          <Text style={[styles.selectLabel, { color: colors.textMuted }]}>
            Участники ({selected.size})
          </Text>

          <FlatList
            data={otherUsers}
            keyExtractor={(item) => item.id}
            renderItem={renderUser}
            keyboardShouldPersistTaps="handled"
          />
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 10,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 0 },
  searchClear: { padding: 4 },
  addBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sectionHeader: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  chatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 14,
  },
  groupIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  chatInfo: { flex: 1 },
  chatHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  chatHeaderRight: { alignItems: 'flex-end', gap: 4 },
  chatName: { fontSize: 17, fontWeight: '500', flex: 1, marginRight: 8 },
  chatTime: { fontSize: 13 },
  chatPreview: { fontSize: 15 },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  unreadBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 20, fontWeight: '600', marginBottom: 8 },
  emptySubtitle: { fontSize: 16, textAlign: 'center', lineHeight: 22 },
  errorText: { fontSize: 16, marginBottom: 12 },
  retryButton: { paddingHorizontal: 28, paddingVertical: 14, borderRadius: 22 },
  retryText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  deleteAction: { justifyContent: 'center', alignItems: 'center', width: 88, paddingHorizontal: 8 },
  deleteActionText: { color: '#fff', fontSize: 13, fontWeight: '600', marginTop: 2 },
  // Modal
  modalContainer: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 19, fontWeight: '700' },
  groupNameInput: {
    marginHorizontal: 18,
    marginTop: 18,
    marginBottom: 14,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 17,
    borderWidth: 1,
  },
  selectLabel: { paddingHorizontal: 18, paddingBottom: 10, fontSize: 15, fontWeight: '600' },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 14,
  },
  userName: { flex: 1, fontSize: 17 },
});

export default ChatsScreen;
