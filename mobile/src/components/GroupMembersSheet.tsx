import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Modal,
  SafeAreaView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { getGroupMembers, removeGroupMember, type GroupMember } from '../api/chats';
import { getOnlineUserIds } from '../api/users';
import Avatar from './Avatar';
import { useTheme } from '../theme/useTheme';
import { useAuthStore } from '../stores/authStore';

const ROLE_EMOJI: Record<string, string> = {
  owner: '👑',
  moderator: '🛡️',
  member: '🐝',
};

interface GroupMembersSheetProps {
  chatId: string;
  visible: boolean;
  onClose: () => void;
  isMod: boolean;
}

const GroupMembersSheet: React.FC<GroupMembersSheetProps> = ({ chatId, visible, onClose, isMod }) => {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const qc = useQueryClient();

  const { data: members = [], isLoading } = useQuery({
    queryKey: ['chat-members', chatId],
    queryFn: () => getGroupMembers(chatId),
    enabled: visible,
  });

  const { data: onlineIds } = useQuery({
    queryKey: ['onlineUsers'],
    queryFn: getOnlineUserIds,
    refetchInterval: 30000,
    enabled: visible,
  });

  const onlineSet = React.useMemo(() => new Set(onlineIds ?? []), [onlineIds]);

  const handleRemove = (member: GroupMember) => {
    Alert.alert(
      'Удалить участника',
      `Удалить ${member.firstName} ${member.lastName} из группы?`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: async () => {
            try {
              await removeGroupMember(chatId, member.id);
              qc.invalidateQueries({ queryKey: ['chat-members', chatId] });
            } catch {
              Alert.alert('Ошибка', 'Не удалось удалить участника');
            }
          },
        },
      ]
    );
  };

  const renderMember = ({ item }: { item: GroupMember }) => {
    const isMe = item.id === user?.id;
    return (
      <View style={[styles.memberRow, { borderBottomColor: colors.border }]}>
        <Avatar uri={item.avatarUrl} firstName={item.firstName} lastName={item.lastName} size={40} isOnline={onlineSet.has(item.id)} />
        <View style={styles.memberInfo}>
          <Text style={[styles.memberName, { color: colors.text }]}>
            {ROLE_EMOJI[item.role] ?? ''} {item.firstName} {item.lastName}
          </Text>
          {isMe && (
            <Text style={[styles.meTag, { color: colors.honey }]}>Это вы</Text>
          )}
        </View>
        {isMod && !isMe && item.role !== 'owner' && (
          <TouchableOpacity onPress={() => handleRemove(item)} style={styles.removeBtn}>
            <Ionicons name="close-circle" size={22} color={colors.error} />
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            Участники ({members.length})
          </Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Text style={[styles.closeBtnText, { color: colors.honey }]}>Закрыть</Text>
          </TouchableOpacity>
        </View>

        {isLoading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.honey} />
          </View>
        ) : (
          <FlatList
            data={[...members].sort((a, b) => {
              const aOnline = onlineSet.has(a.id) ? 0 : 1;
              const bOnline = onlineSet.has(b.id) ? 0 : 1;
              return aOnline - bOnline;
            })}
            keyExtractor={(item) => item.id}
            renderItem={renderMember}
            contentContainerStyle={styles.list}
          />
        )}
      </SafeAreaView>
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
  closeBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  closeBtnText: { fontSize: 15, fontWeight: '600' },
  loading: { paddingVertical: 32, alignItems: 'center' },
  list: { paddingVertical: 4 },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  memberInfo: { flex: 1 },
  memberName: { fontSize: 15, fontWeight: '500' },
  meTag: { fontSize: 11, fontWeight: '600', marginTop: 1 },
  removeBtn: { padding: 4 },
});

export default React.memo(GroupMembersSheet);
