import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  RefreshControl,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getUsers,
  getAdminStats,
  banUser,
  unbanUser,
  updateUserRole,
} from '../api/users';
import type { User } from '../api/auth';
import { useAuthStore } from '../stores/authStore';
import Avatar from '../components/Avatar';
import { useTheme } from '../theme/useTheme';
import { getErrorMessage } from '../api/client';

const ROLE_EMOJI: Record<string, string> = {
  owner: '👑',
  moderator: '🛡',
  member: '🐝',
};

const AdminScreen: React.FC = () => {
  const { user: currentUser } = useAuthStore();
  const { colors } = useTheme();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');

  const { data: users = [], isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['users'],
    queryFn: getUsers,
    refetchInterval: 10000,
  });

  const { data: stats } = useQuery({
    queryKey: ['adminStats'],
    queryFn: getAdminStats,
  });

  const banMutation = useMutation({
    mutationFn: (userId: string) => banUser(userId),
    onSuccess: () => {
      Alert.alert('Готово', 'Пользователь заблокирован');
      qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => Alert.alert('Ошибка', getErrorMessage(err)),
  });

  const unbanMutation = useMutation({
    mutationFn: (userId: string) => unbanUser(userId),
    onSuccess: () => {
      Alert.alert('Готово', 'Пользователь разблокирован');
      qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => Alert.alert('Ошибка', getErrorMessage(err)),
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: string }) =>
      updateUserRole(userId, role),
    onSuccess: () => {
      Alert.alert('Готово', 'Роль обновлена');
      qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => Alert.alert('Ошибка', getErrorMessage(err)),
  });

  const filtered = users.filter((u) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return `${u.firstName} ${u.lastName}`.toLowerCase().includes(q) ||
      (u.email && u.email.toLowerCase().includes(q));
  });

  const handleBan = (u: User) => {
    Alert.alert('Бан', `Заблокировать ${u.firstName} ${u.lastName}?`, [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Заблокировать', style: 'destructive', onPress: () => banMutation.mutate(u.id) },
    ]);
  };

  const handleUnban = (u: User) => {
    unbanMutation.mutate(u.id);
  };

  const handleRole = (u: User) => {
    const options = [
      { text: '🐝 Участник', onPress: () => roleMutation.mutate({ userId: u.id, role: 'member' }) },
      { text: '🛡 Модератор', onPress: () => roleMutation.mutate({ userId: u.id, role: 'moderator' }) },
      { text: 'Отмена', style: 'cancel' as const },
    ];
    Alert.alert('Изменить роль', `${u.firstName} ${u.lastName}`, options);
  };

  const renderUser = ({ item: u }: { item: User }) => {
    const isMe = u.id === currentUser?.id;
    const isBanned = u.status === 'banned';

    return (
      <View style={[styles.card, { backgroundColor: colors.bg, borderColor: colors.border }]}>
        <Avatar uri={u.avatarUrl} firstName={u.firstName} lastName={u.lastName} size={44} />
        <View style={styles.info}>
          <Text style={[styles.name, { color: colors.text }]}>
            {ROLE_EMOJI[u.role]} {u.firstName} {u.lastName}
          </Text>
          <Text style={[styles.email, { color: colors.textMuted }]}>{u.email}</Text>
          {isBanned && (
            <Text style={[styles.bannedBadge, { color: colors.error }]}>Заблокирован</Text>
          )}
        </View>
        {!isMe && u.role !== 'owner' && (
          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: colors.honeyLight }]}
              onPress={() => handleRole(u)}
            >
              <Ionicons name="shield-outline" size={16} color={colors.honey} />
            </TouchableOpacity>
            {isBanned ? (
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: '#e8f5e9' }]}
                onPress={() => handleUnban(u)}
              >
                <Ionicons name="checkmark-circle-outline" size={16} color="#4caf50" />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: '#ffebee' }]}
                onPress={() => handleBan(u)}
              >
                <Ionicons name="ban-outline" size={16} color={colors.error} />
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bgPanel }]}>
      {/* Stats */}
      {stats && (
        <View style={[styles.statsRow, { borderBottomColor: colors.border }]}>
          <View style={[styles.statCard, { backgroundColor: colors.bg }]}>
            <Text style={[styles.statValue, { color: colors.honey }]}>{stats.totalMessages}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Сообщений</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.bg }]}>
            <Text style={[styles.statValue, { color: colors.honey }]}>{stats.messagesToday}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Сегодня</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.bg }]}>
            <Text style={[styles.statValue, { color: colors.honey }]}>{stats.activeUsersToday}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Активных</Text>
          </View>
        </View>
      )}

      {/* Search */}
      <View style={[styles.searchWrap, { backgroundColor: colors.bg, borderBottomColor: colors.border }]}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Поиск по имени или email..."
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

      {/* Users list */}
      <FlatList
        data={filtered}
        keyExtractor={(u) => u.id}
        renderItem={renderUser}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor={colors.honey}
            colors={[colors.honey]}
          />
        }
        contentContainerStyle={styles.list}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  statsRow: {
    flexDirection: 'row',
    padding: 12,
    gap: 8,
    borderBottomWidth: 1,
  },
  statCard: {
    flex: 1,
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 8,
    borderBottomWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 4,
  },
  list: {
    padding: 8,
    gap: 6,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 10,
  },
  info: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
  },
  email: {
    fontSize: 12,
    marginTop: 1,
  },
  bannedBadge: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    gap: 6,
  },
  actionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default AdminScreen;
