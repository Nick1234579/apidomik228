import React, { useState } from 'react';
import {
  View,
  FlatList,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  Alert,
} from 'react-native';
import { useQuery, useMutation } from '@tanstack/react-query';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { getUsers, getOnlineUserIds } from '../api/users';
import { getOrCreateDirect } from '../api/chats';
import type { User } from '../api/auth';
import { useAuthStore } from '../stores/authStore';
import UserCard from '../components/UserCard';
import { useTheme } from '../theme/useTheme';
import type { MainTabParamList, RootStackParamList } from '../navigation/AppNavigator';

type Props = {
  navigation: CompositeNavigationProp<
    BottomTabNavigationProp<MainTabParamList, 'Users'>,
    NativeStackNavigationProp<RootStackParamList>
  >;
};

const UsersScreen: React.FC<Props> = ({ navigation }) => {
  const { user: currentUser } = useAuthStore();
  const { colors } = useTheme();
  const [searchText, setSearchText] = useState('');

  const { data: users, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ['users'],
    queryFn: getUsers,
    staleTime: 60000,
  });

  const { data: onlineIds } = useQuery({
    queryKey: ['onlineUsers'],
    queryFn: getOnlineUserIds,
    refetchInterval: 30000,
  });

  const onlineSet = React.useMemo(() => new Set(onlineIds ?? []), [onlineIds]);

  const openDMMutation = useMutation({
    mutationFn: (userId: string) => getOrCreateDirect(userId),
    onSuccess: (chat, userId) => {
      const targetUser = users?.find((u) => u.id === userId);
      (navigation as unknown as NativeStackNavigationProp<RootStackParamList>).navigate('DMChat', {
        chatId: chat.id,
        userId,
        userName: targetUser
          ? `${targetUser.firstName} ${targetUser.lastName}`
          : 'Личное сообщение',
      });
    },
    onError: () => {
      Alert.alert('Ошибка', 'Не удалось открыть чат');
    },
  });

  const filteredUsers = (users ?? []).filter((u) => {
    if (u.id === currentUser?.id) return false;
    if (!searchText.trim()) return true;
    const q = searchText.toLowerCase();
    return (
      u.firstName.toLowerCase().includes(q) ||
      u.lastName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  });

  const renderUser = ({ item }: { item: User }) => (
    <UserCard
      user={item}
      isOnline={onlineSet.has(item.id)}
      onPress={() => {
        (navigation as unknown as NativeStackNavigationProp<RootStackParamList>).navigate('UserProfile', {
          userId: item.id,
        });
      }}
      rightElement={
        <TouchableOpacity
          style={[styles.messageButton, { backgroundColor: colors.honeyLight }]}
          onPress={() => openDMMutation.mutate(item.id)}
          disabled={openDMMutation.isPending}
        >
          <Ionicons name="chatbubble-outline" size={24} color="#F28C00" />
        </TouchableOpacity>
      }
    />
  );

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.honey} size="large" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <Text style={[styles.errorText, { color: colors.error }]}>Ошибка загрузки пользователей</Text>
        <TouchableOpacity style={[styles.retryButton, { backgroundColor: colors.honey }]} onPress={() => refetch()}>
          <Text style={styles.retryText}>Повторить</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bgPanel }]}>
      {/* Поиск */}
      <View style={[styles.searchContainer, { backgroundColor: colors.bg, borderBottomColor: colors.border }]}>
        <Ionicons name="search" size={22} color={colors.textMuted} style={styles.searchIcon} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Поиск участников..."
          placeholderTextColor={colors.textMuted}
          value={searchText}
          onChangeText={setSearchText}
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
      </View>

      <FlatList
        data={filteredUsers}
        keyExtractor={(item) => item.id}
        renderItem={renderUser}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor={colors.honey}
            colors={[colors.honey]}
          />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyEmoji}>👥</Text>
            <Text style={[styles.emptyTitle, { color: colors.textMuted }]}>
              {searchText ? 'Пользователи не найдены' : 'Нет участников'}
            </Text>
            {searchText.length > 0 && (
              <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
                Попробуйте изменить запрос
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
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 17,
    paddingVertical: 6,
  },
  messageButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
  },
  empty: {
    alignItems: 'center',
    paddingTop: 80,
    paddingHorizontal: 32,
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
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

export default UsersScreen;
