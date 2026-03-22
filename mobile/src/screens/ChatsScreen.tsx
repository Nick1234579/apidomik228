import React, { useState } from 'react';
import {
  View,
  FlatList,
  Text,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import dayjs from 'dayjs';
import 'dayjs/locale/ru';
import { getChats } from '../api/chats';
import type { Chat } from '../api/chats';
import { useAuthStore } from '../stores/authStore';
import Avatar from '../components/Avatar';
import { ChatItemSkeleton } from '../components/SkeletonLoader';
import { useTheme } from '../theme/useTheme';
import type { MainTabParamList } from '../navigation/AppNavigator';
import type { RootStackParamList } from '../navigation/AppNavigator';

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

  const { data: chats, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ['chats'],
    queryFn: getChats,
    refetchInterval: 30000,
  });

  const getOtherParticipant = (chat: Chat) => {
    return chat.participants.find((p) => p.id !== user?.id) ?? chat.participants[0];
  };

  const filteredChats = (chats ?? []).filter((chat) => {
    if (!searchText.trim()) return true;
    const other = getOtherParticipant(chat);
    const q = searchText.toLowerCase();
    const name = `${other?.firstName ?? ''} ${other?.lastName ?? ''}`.toLowerCase();
    return name.includes(q);
  });

  const renderChat = ({ item }: { item: Chat }) => {
    const other = getOtherParticipant(item);
    const lastMsg = item.lastMessage;
    const timeStr = lastMsg
      ? dayjs(lastMsg.createdAt).isSame(dayjs(), 'day')
        ? dayjs(lastMsg.createdAt).format('HH:mm')
        : dayjs(lastMsg.createdAt).isSame(dayjs(), 'week')
          ? dayjs(lastMsg.createdAt).format('dd')
          : dayjs(lastMsg.createdAt).format('D MMM')
      : '';

    const isMine = lastMsg?.senderId === user?.id;
    const preview = lastMsg
      ? lastMsg.type === 'image'
        ? `${isMine ? 'Вы: ' : ''}🖼 Изображение`
        : `${isMine ? 'Вы: ' : ''}${lastMsg.content}`
      : 'Нет сообщений';

    const unread = item.unreadCount ?? 0;

    return (
      <TouchableOpacity
        style={[
          styles.chatItem,
          { backgroundColor: colors.bg, borderBottomColor: colors.border },
        ]}
        onPress={() =>
          (navigation as NativeStackNavigationProp<RootStackParamList>).navigate('DMChat', {
            chatId: item.id,
            userId: other?.id ?? '',
            userName: other ? `${other.firstName} ${other.lastName}` : 'Чат',
          })
        }
        activeOpacity={0.7}
      >
        <Avatar
          uri={other?.avatarUrl}
          firstName={other?.firstName}
          lastName={other?.lastName}
          size={52}
        />
        <View style={styles.chatInfo}>
          <View style={styles.chatHeader}>
            <Text style={[styles.chatName, { color: colors.text }, unread > 0 && styles.chatNameBold]} numberOfLines={1}>
              {other ? `${other.firstName} ${other.lastName}` : 'Чат'}
            </Text>
            <Text style={[styles.chatTime, { color: unread > 0 ? colors.honey : colors.textMuted }]}>
              {timeStr}
            </Text>
          </View>
          <View style={styles.chatFooter}>
            <Text
              style={[styles.chatPreview, { color: unread > 0 ? colors.text : colors.textMuted }]}
              numberOfLines={1}
            >
              {preview}
            </Text>
            {unread > 0 && (
              <View style={[styles.unreadBadge, { backgroundColor: colors.honey }]}>
                <Text style={styles.unreadCount}>
                  {unread > 99 ? '99+' : unread}
                </Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <ChatItemSkeleton key={i} />
        ))}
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
      {/* Search bar */}
      <View style={[styles.searchContainer, { backgroundColor: colors.bgPanel, borderBottomColor: colors.border }]}>
        <Ionicons name="search" size={18} color={colors.textMuted} style={styles.searchIcon} />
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
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={filteredChats}
        keyExtractor={(item) => item.id}
        renderItem={renderChat}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor={colors.honey}
            colors={[colors.honey]}
          />
        }
        ListEmptyComponent={
          <View style={[styles.empty, { backgroundColor: colors.bg }]}>
            <Text style={styles.emptyEmoji}>{searchText ? '🔍' : '💬'}</Text>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {searchText ? 'Чаты не найдены' : 'Нет личных сообщений'}
            </Text>
            {!searchText && (
              <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
                Откройте вкладку «Участники» и начните переписку
              </Text>
            )}
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 4,
  },
  searchClear: {
    padding: 4,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  chatInfo: {
    flex: 1,
  },
  chatHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  chatName: {
    fontSize: 15,
    fontWeight: '500',
    flex: 1,
    marginRight: 8,
  },
  chatNameBold: {
    fontWeight: '700',
  },
  chatTime: {
    fontSize: 12,
  },
  chatFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chatPreview: {
    fontSize: 13,
    flex: 1,
    marginRight: 8,
  },
  unreadBadge: {
    borderRadius: 12,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadCount: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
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
  errorText: {
    fontSize: 15,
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
});

export default ChatsScreen;
