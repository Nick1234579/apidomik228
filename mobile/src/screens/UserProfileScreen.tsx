import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  SafeAreaView,
  Alert,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { getUserById, blockUser, unblockUser, getBlockedUsers } from '../api/users';
import { getOrCreateDirect, removeGroupMember } from '../api/chats';
import { useAuthStore } from '../stores/authStore';
import Avatar from '../components/Avatar';
import ReportModal from '../components/ReportModal';
import { GROUP_CHAT_ID } from '../config';
import { useTheme } from '../theme/useTheme';
import type { RootStackParamList } from '../navigation/AppNavigator';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'UserProfile'>;
  route: RouteProp<RootStackParamList, 'UserProfile'>;
};

const roleLabels: Record<string, { label: string; color: string }> = {
  owner: { label: '👑 Владелец', color: '#E8951F' },
  moderator: { label: '🛡 Модератор', color: '#2196F3' },
  member: { label: '🐝 Участник', color: '#F5A623' },
};

const UserProfileScreen: React.FC<Props> = ({ navigation, route }) => {
  const { userId } = route.params;
  const { user: currentUser } = useAuthStore();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [reportVisible, setReportVisible] = useState(false);

  const { data: profile, isLoading, error } = useQuery({
    queryKey: ['user', userId],
    queryFn: () => getUserById(userId),
    staleTime: 60000,
  });

  const { data: blockedUsers } = useQuery({
    queryKey: ['blockedUsers'],
    queryFn: getBlockedUsers,
    staleTime: 30000,
  });

  const isBlocked = blockedUsers?.some((u) => u.id === userId) ?? false;

  const blockMutation = useMutation({
    mutationFn: () => (isBlocked ? unblockUser(userId) : blockUser(userId)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['blockedUsers'] });
      Alert.alert(isBlocked ? 'Разблокировано' : 'Заблокировано',
        isBlocked
          ? `${profile?.firstName} разблокирован(а)`
          : `${profile?.firstName} заблокирован(а)`
      );
    },
    onError: () => {
      Alert.alert('Ошибка', 'Не удалось выполнить действие');
    },
  });

  const openDMMutation = useMutation({
    mutationFn: () => getOrCreateDirect(userId),
    onSuccess: (chat) => {
      navigation.navigate('DMChat', {
        chatId: chat.id,
        userId,
        userName: profile ? `${profile.firstName} ${profile.lastName}` : 'Личное сообщение',
      });
    },
    onError: () => {
      Alert.alert('Ошибка', 'Не удалось открыть чат');
    },
  });

  const isMod = currentUser?.role === 'owner' || currentUser?.role === 'moderator';

  const kickMutation = useMutation({
    mutationFn: () => removeGroupMember(GROUP_CHAT_ID, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-members', GROUP_CHAT_ID] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      Alert.alert('Готово', `${profile?.firstName} удалён(а) из общего чата`, [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.error?.message ?? error?.message ?? 'Не удалось удалить из чата';
      Alert.alert('Ошибка', msg);
    },
  });

  const handleKick = () => {
    Alert.alert(
      'Удалить участника',
      `Удалить ${profile?.firstName} ${profile?.lastName} из сообщества? Пользователь потеряет доступ к приложению.`,
      [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Удалить', style: 'destructive', onPress: () => kickMutation.mutate() },
      ]
    );
  };

  const handleBlock = () => {
    if (isBlocked) {
      blockMutation.mutate();
    } else {
      Alert.alert(
        'Заблокировать',
        `Заблокировать ${profile?.firstName} ${profile?.lastName}? Вы не будете получать сообщения от этого пользователя.`,
        [
          { text: 'Отмена', style: 'cancel' },
          { text: 'Заблокировать', style: 'destructive', onPress: () => blockMutation.mutate() },
        ]
      );
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.honey} size="large" />
      </View>
    );
  }

  if (error || !profile) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <Text style={[styles.errorText, { color: colors.error }]}>Пользователь не найден</Text>
      </View>
    );
  }

  const roleInfo = roleLabels[profile.role] ?? roleLabels.member;
  const isCurrentUser = profile.id === currentUser?.id;

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.bgPanel }]}>
      <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
        {/* Шапка профиля */}
        <View style={[styles.header, { backgroundColor: colors.bg, borderBottomColor: colors.border }]}>
          <View style={styles.avatarWrapper}>
            <Avatar
              uri={profile.avatarUrl}
              firstName={profile.firstName}
              lastName={profile.lastName}
              size={96}
            />
          </View>

          <Text style={[styles.fullName, { color: colors.text }]}>
            {profile.firstName} {profile.lastName}
          </Text>

          {/* Бейдж роли */}
          <View
            style={[
              styles.roleBadge,
              {
                backgroundColor: `${roleInfo.color}20`,
                borderColor: `${roleInfo.color}40`,
              },
            ]}
          >
            <Text style={[styles.roleBadgeText, { color: roleInfo.color }]}>
              {roleInfo.label}
            </Text>
          </View>

          <Text style={[styles.emailText, { color: colors.textMuted }]}>{profile.email}</Text>
          <Text style={[styles.memberSince, { color: colors.textMuted }]}>
            Участник с{' '}
            {new Date(profile.createdAt).toLocaleDateString('ru-RU', {
              month: 'long',
              year: 'numeric',
            })}
          </Text>
        </View>

        {/* О пользователе */}
        <View style={[styles.section, { backgroundColor: colors.bg, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>О пчеловоде</Text>
          {profile.bio ? (
            <Text style={[styles.bioText, { color: colors.text }]}>{profile.bio}</Text>
          ) : (
            <Text style={[styles.noBioText, { color: colors.textMuted }]}>
              Пользователь пока не рассказал о себе
            </Text>
          )}
        </View>

        {/* Действия */}
        {!isCurrentUser && (
          <View style={[styles.section, { backgroundColor: colors.bg, borderColor: colors.border }]}>
            <TouchableOpacity
              style={[styles.messageButton, { backgroundColor: colors.honey }]}
              onPress={() => openDMMutation.mutate()}
              disabled={openDMMutation.isPending}
              activeOpacity={0.8}
            >
              {openDMMutation.isPending ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Ionicons name="chatbubble" size={18} color="#fff" />
                  <Text style={styles.messageButtonText}>Написать сообщение</Text>
                </>
              )}
            </TouchableOpacity>

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.actionButton, { backgroundColor: colors.bgInput, borderColor: colors.border }]}
                onPress={handleBlock}
                disabled={blockMutation.isPending}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={isBlocked ? 'checkmark-circle-outline' : 'ban'}
                  size={18}
                  color={isBlocked ? colors.success : colors.error}
                />
                <Text style={[styles.actionButtonText, { color: isBlocked ? colors.success : colors.error }]}>
                  {isBlocked ? 'Разблокировать' : 'Заблокировать'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionButton, { backgroundColor: colors.bgInput, borderColor: colors.border }]}
                onPress={() => setReportVisible(true)}
                activeOpacity={0.7}
              >
                <Ionicons name="flag-outline" size={18} color={colors.error} />
                <Text style={[styles.actionButtonText, { color: colors.error }]}>
                  Пожаловаться
                </Text>
              </TouchableOpacity>
            </View>

            {isMod && profile.role !== 'owner' && (
              <TouchableOpacity
                style={[styles.kickButton, { backgroundColor: colors.bgInput, borderColor: colors.border }]}
                onPress={handleKick}
                disabled={kickMutation.isPending}
                activeOpacity={0.7}
              >
                <Ionicons name="person-remove-outline" size={18} color={colors.error} />
                <Text style={[styles.actionButtonText, { color: colors.error }]}>
                  {kickMutation.isPending ? 'Удаление...' : 'Удалить из сообщества'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>

      {/* Report modal */}
      {profile && (
        <ReportModal
          visible={reportVisible}
          onClose={() => setReportVisible(false)}
          reportedUserId={userId}
          reportedUserName={`${profile.firstName} ${profile.lastName}`}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderBottomWidth: 1,
  },
  avatarWrapper: {
    marginBottom: 4,
  },
  fullName: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: 12,
    textAlign: 'center',
  },
  roleBadge: {
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
  },
  roleBadgeText: {
    fontSize: 13,
    fontWeight: '600',
  },
  emailText: {
    fontSize: 13,
    marginTop: 8,
  },
  memberSince: {
    fontSize: 12,
    marginTop: 4,
  },
  section: {
    marginTop: 12,
    padding: 20,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 10,
  },
  bioText: {
    fontSize: 15,
    lineHeight: 22,
  },
  noBioText: {
    fontSize: 14,
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: 4,
  },
  messageButton: {
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  messageButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  actionButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  kickButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 12,
  },
  errorText: {
    fontSize: 16,
  },
});

export default UserProfileScreen;
