import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Pressable,
  FlatList,
  StyleSheet,
  Modal,
  Alert,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { getGroupMembers, removeGroupMember, inviteToGroup, uploadGroupAvatar, type GroupMember } from '../api/chats';
import { getUsers, getOnlineUserIds } from '../api/users';
import Avatar from './Avatar';
import { useTheme } from '../theme/useTheme';
import { useAuthStore } from '../stores/authStore';
import { compressAvatar } from '../utils/compressImage';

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
  groupAvatarUrl?: string | null;
  onSearchPress?: () => void;
}

const GroupMembersSheet: React.FC<GroupMembersSheetProps> = ({ chatId, visible, onClose, isMod, groupAvatarUrl, onSearchPress }) => {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [showInvite, setShowInvite] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [inviting, setInviting] = useState(false);
  const [search, setSearch] = useState('');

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

  const { data: allUsers = [] } = useQuery({
    queryKey: ['users'],
    queryFn: getUsers,
    enabled: showInvite,
  });

  const onlineSet = useMemo(() => new Set(onlineIds ?? []), [onlineIds]);

  const memberIds = useMemo(() => new Set(members.map((m) => m.id)), [members]);

  const nonMembers = useMemo(() => {
    const q = search.toLowerCase().trim();
    return allUsers
      .filter((u) => !memberIds.has(u.id) && u.status !== 'banned')
      .filter((u) => {
        if (!q) return true;
        const name = `${u.firstName} ${u.lastName}`.toLowerCase();
        return name.includes(q) || u.email.toLowerCase().includes(q);
      });
  }, [allUsers, memberIds, search]);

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

  const toggleSelect = (userId: string) => {
    setSelected((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleInvite = async () => {
    if (selected.length === 0) return;
    setInviting(true);
    try {
      await inviteToGroup(chatId, selected);
      qc.invalidateQueries({ queryKey: ['chat-members', chatId] });
      setSelected([]);
      setSearch('');
      setShowInvite(false);
    } catch {
      Alert.alert('Ошибка', 'Не удалось добавить участников');
    }
    setInviting(false);
  };

  const handleChangeAvatar = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (result.canceled || !result.assets?.[0]) return;
    setUploadingAvatar(true);
    try {
      const compressed = await compressAvatar(result.assets[0].uri);
      await uploadGroupAvatar(chatId, compressed);
      qc.invalidateQueries({ queryKey: ['chats'] });
    } catch (e: any) {
      const serverErr = e?.response?.data?.error;
      const msg = typeof serverErr === 'string' ? serverErr : serverErr?.message ?? e?.message ?? 'Неизвестная ошибка';
      console.error('Upload group avatar error:', msg, JSON.stringify(e?.response?.data));
      Alert.alert('Ошибка', `Не удалось загрузить аватар: ${msg}`);
    }
    setUploadingAvatar(false);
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
      <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            Участники ({members.length})
          </Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Text style={[styles.closeBtnText, { color: colors.honey }]}>Закрыть</Text>
          </TouchableOpacity>
        </View>

        {onSearchPress && (
          <TouchableOpacity
            style={[styles.avatarChangeBtn, { borderBottomColor: colors.border }]}
            onPress={() => {
              onClose();
              setTimeout(() => onSearchPress(), 250);
            }}
            activeOpacity={0.7}
          >
            <View style={[styles.avatarPlaceholder, { backgroundColor: colors.honeyLight }]}>
              <Ionicons name="search" size={22} color={colors.honey} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.avatarChangeBtnText, { color: colors.text }]}>
                Поиск по сообщениям
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </TouchableOpacity>
        )}

        {isMod && (
          <Pressable
            style={({ pressed }) => [
              styles.avatarChangeBtn,
              { borderBottomColor: colors.border, opacity: uploadingAvatar ? 0.6 : pressed ? 0.7 : 1 },
            ]}
            onPress={handleChangeAvatar}
            disabled={uploadingAvatar}
            hitSlop={10}
            pressRetentionOffset={20}
            accessibilityRole="button"
          >
            {groupAvatarUrl ? (
              <Avatar uri={groupAvatarUrl} firstName="" lastName="" size={48} />
            ) : (
              <View style={[styles.avatarPlaceholder, { backgroundColor: colors.honeyLight }]}>
                <Ionicons name="camera" size={22} color={colors.honey} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.avatarChangeBtnText, { color: colors.text }]}>
                {groupAvatarUrl ? 'Изменить фото группы' : 'Добавить фото группы'}
              </Text>
            </View>
            {uploadingAvatar ? (
              <ActivityIndicator color={colors.honey} size="small" />
            ) : (
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            )}
          </Pressable>
        )}

        {isMod && (
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: colors.honey }]}
            onPress={() => setShowInvite(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="person-add" size={18} color="#fff" />
            <Text style={styles.addBtnText}>Добавить участников</Text>
          </TouchableOpacity>
        )}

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
      </View>

      {/* Invite Modal */}
      <Modal visible={showInvite} animationType="slide" onRequestClose={() => setShowInvite(false)}>
        <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Добавить участников</Text>
            <TouchableOpacity onPress={() => { setShowInvite(false); setSelected([]); setSearch(''); }} style={styles.closeBtn}>
              <Text style={[styles.closeBtnText, { color: colors.honey }]}>Отмена</Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.searchBox, { backgroundColor: colors.bgPanel, borderBottomColor: colors.border }]}>
            <Ionicons name="search" size={18} color={colors.textMuted} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder="Поиск пользователей..."
              placeholderTextColor={colors.textMuted}
              value={search}
              onChangeText={setSearch}
              autoCorrect={false}
            />
          </View>

          <FlatList
            data={nonMembers}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                Нет пользователей для добавления
              </Text>
            }
            renderItem={({ item }) => {
              const isSelected = selected.includes(item.id);
              return (
                <TouchableOpacity
                  style={[styles.memberRow, { borderBottomColor: colors.border, backgroundColor: isSelected ? colors.honeyLight : 'transparent' }]}
                  onPress={() => toggleSelect(item.id)}
                  activeOpacity={0.7}
                >
                  <Avatar uri={item.avatarUrl} firstName={item.firstName} lastName={item.lastName} size={40} isOnline={onlineSet.has(item.id)} />
                  <View style={styles.memberInfo}>
                    <Text style={[styles.memberName, { color: colors.text }]}>
                      {item.firstName} {item.lastName}
                    </Text>
                  </View>
                  <Ionicons
                    name={isSelected ? 'checkbox' : 'square-outline'}
                    size={24}
                    color={isSelected ? colors.honey : colors.textMuted}
                  />
                </TouchableOpacity>
              );
            }}
          />

          {selected.length > 0 && (
            <View style={[styles.inviteFooter, { backgroundColor: colors.bg, borderTopColor: colors.border }]}>
              <TouchableOpacity
                style={[styles.inviteBtn, { backgroundColor: colors.honey }]}
                onPress={handleInvite}
                disabled={inviting}
                activeOpacity={0.7}
              >
                {inviting ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.inviteBtnText}>
                    Добавить ({selected.length})
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </Modal>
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
  avatarChangeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  avatarChangeBtnText: {
    fontSize: 15,
    fontWeight: '500',
  },
  avatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 16,
    marginVertical: 12,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
  },
  addBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 4 },
  emptyText: { textAlign: 'center', paddingVertical: 32, fontSize: 14 },
  inviteFooter: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  inviteBtn: {
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 12,
  },
  inviteBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});

export default React.memo(GroupMembersSheet);
