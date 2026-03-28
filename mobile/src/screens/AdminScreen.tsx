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
import { apiClient } from '../api/client';
import type { User } from '../api/auth';
import { useAuthStore } from '../stores/authStore';
import Avatar from '../components/Avatar';
import { useTheme } from '../theme/useTheme';
import { getErrorMessage } from '../api/client';

interface Report {
  id: string;
  reason: string;
  status: string;
  createdAt: string;
  messageId: string | null;
  reportedUserId: string;
  reportedFirstName: string;
  reportedLastName: string;
  reporterId: string;
  reporterFirstName: string;
  reporterLastName: string;
}

async function getReports(): Promise<Report[]> {
  const res = await apiClient.get<{ ok: boolean; data: Report[] }>('/api/reports');
  return res.data.data ?? [];
}

const ROLE_EMOJI: Record<string, string> = {
  owner: '👑',
  moderator: '🛡',
  member: '🐝',
};

type Tab = 'users' | 'reports';

const AdminScreen: React.FC = () => {
  const { user: currentUser } = useAuthStore();
  const { colors } = useTheme();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<Tab>('users');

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

  const { data: reports = [], refetch: refetchReports, isRefetching: isRefetchingReports } = useQuery({
    queryKey: ['reports'],
    queryFn: getReports,
    enabled: tab === 'reports',
    refetchInterval: 15000,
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

  const renderReport = ({ item: r }: { item: Report }) => {
    const date = new Date(r.createdAt).toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    const statusColors: Record<string, string> = {
      pending: colors.honey,
      reviewed: colors.success,
      dismissed: colors.textMuted,
    };
    const statusLabels: Record<string, string> = {
      pending: 'Новая',
      reviewed: 'Рассмотрена',
      dismissed: 'Отклонена',
    };

    return (
      <View style={[styles.card, { backgroundColor: colors.bg, borderColor: colors.border }]}>
        <View style={styles.info}>
          <View style={styles.reportHeader}>
            <Ionicons name="flag" size={14} color={colors.error} />
            <Text style={[styles.name, { color: colors.text }]}>
              {r.reportedFirstName} {r.reportedLastName}
            </Text>
            <View style={[styles.statusBadge, { backgroundColor: `${statusColors[r.status] ?? colors.textMuted}20` }]}>
              <Text style={[styles.statusText, { color: statusColors[r.status] ?? colors.textMuted }]}>
                {statusLabels[r.status] ?? r.status}
              </Text>
            </View>
          </View>
          <Text style={[styles.reportReason, { color: colors.text }]}>{r.reason}</Text>
          <Text style={[styles.email, { color: colors.textMuted }]}>
            От: {r.reporterFirstName} {r.reporterLastName} · {date}
          </Text>
          {r.messageId && (
            <Text style={[styles.email, { color: colors.textMuted }]}>
              Привязано к сообщению
            </Text>
          )}
        </View>
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: '#ffebee' }]}
          onPress={() => {
            Alert.alert(
              'Действие',
              `Жалоба на ${r.reportedFirstName} ${r.reportedLastName}`,
              [
                {
                  text: 'Забанить пользователя',
                  style: 'destructive',
                  onPress: () => banMutation.mutate(r.reportedUserId),
                },
                { text: 'Закрыть', style: 'cancel' },
              ]
            );
          }}
        >
          <Ionicons name="ban-outline" size={16} color={colors.error} />
        </TouchableOpacity>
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

      {/* Tabs */}
      <View style={[styles.tabRow, { borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'users' && { borderBottomColor: colors.honey, borderBottomWidth: 2 }]}
          onPress={() => setTab('users')}
        >
          <Ionicons name="people" size={16} color={tab === 'users' ? colors.honey : colors.textMuted} />
          <Text style={[styles.tabText, { color: tab === 'users' ? colors.honey : colors.textMuted }]}>
            Пользователи
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'reports' && { borderBottomColor: colors.honey, borderBottomWidth: 2 }]}
          onPress={() => setTab('reports')}
        >
          <Ionicons name="flag" size={16} color={tab === 'reports' ? colors.honey : colors.textMuted} />
          <Text style={[styles.tabText, { color: tab === 'reports' ? colors.honey : colors.textMuted }]}>
            Жалобы{reports.length > 0 ? ` (${reports.filter(r => r.status === 'pending').length})` : ''}
          </Text>
        </TouchableOpacity>
      </View>

      {tab === 'users' ? (
        <>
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
        </>
      ) : (
        /* Reports list */
        <FlatList
          data={reports}
          keyExtractor={(r) => r.id}
          renderItem={renderReport}
          refreshControl={
            <RefreshControl
              refreshing={isRefetchingReports}
              onRefresh={refetchReports}
              tintColor={colors.honey}
              colors={[colors.honey]}
            />
          }
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.emptyReports}>
              <Ionicons name="checkmark-circle-outline" size={48} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>Жалоб нет</Text>
            </View>
          }
        />
      )}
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
  tabRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
  },
  reportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  reportReason: {
    fontSize: 14,
    marginBottom: 4,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    marginLeft: 'auto',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  emptyReports: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 60,
    gap: 12,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '500',
  },
});

export default AdminScreen;
