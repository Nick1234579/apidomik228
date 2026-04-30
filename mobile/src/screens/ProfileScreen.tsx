import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  ScrollView,
  SafeAreaView,
  Switch,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { compressAvatar } from '../utils/compressImage';
import { Ionicons } from '@expo/vector-icons';
import { updateProfile, uploadAvatar, deleteAccount, getBlockedUsers, unblockUser, type BlockedUser } from '../api/users';
import { useAuthStore } from '../stores/authStore';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { useThemeStore } from '../stores/themeStore';
import Avatar from '../components/Avatar';
import { useTheme } from '../theme/useTheme';
import { getErrorMessage } from '../api/client';

const ProfileScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, setUser, logout } = useAuthStore();
  const { isDark, toggle: toggleTheme } = useThemeStore();
  const { colors } = useTheme();
  const queryClient = useQueryClient();

  const { data: blockedUsers } = useQuery({
    queryKey: ['blockedUsers'],
    queryFn: getBlockedUsers,
    staleTime: 30000,
  });

  const handleUnblock = (blocked: BlockedUser) => {
    Alert.alert(
      'Разблокировать',
      `Разблокировать ${blocked.firstName} ${blocked.lastName}?`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Разблокировать',
          onPress: async () => {
            try {
              await unblockUser(blocked.id);
              queryClient.invalidateQueries({ queryKey: ['blockedUsers'] });
            } catch {
              Alert.alert('Ошибка', 'Не удалось разблокировать');
            }
          },
        },
      ]
    );
  };
  const [editing, setEditing] = useState(false);
  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [avatarUploading, setAvatarUploading] = useState(false);

  const updateMutation = useMutation({
    mutationFn: () => updateProfile({ firstName, lastName, bio }),
    onSuccess: (updatedUser) => {
      setUser(updatedUser);
      setEditing(false);
      Alert.alert('Готово', 'Профиль обновлён');
    },
    onError: (err) => {
      Alert.alert('Ошибка', getErrorMessage(err));
    },
  });

  const handleAvatarPress = async () => {
    if (!editing) return;

    Alert.alert('Изменить фото', undefined, [
      {
        text: 'Галерея',
        onPress: async () => {
          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!perm.granted) {
            Alert.alert('Нет доступа', 'Разрешите доступ к галерее');
            return;
          }
          const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 0.6,
            allowsEditing: true,
            aspect: [1, 1],
          });
          if (!result.canceled && result.assets[0]) {
            const compressed = await compressAvatar(result.assets[0].uri);
            await doUploadAvatar(compressed);
          }
        },
      },
      {
        text: 'Камера',
        onPress: async () => {
          const perm = await ImagePicker.requestCameraPermissionsAsync();
          if (!perm.granted) {
            Alert.alert('Нет доступа', 'Разрешите доступ к камере');
            return;
          }
          const result = await ImagePicker.launchCameraAsync({
            quality: 0.6,
            allowsEditing: true,
            aspect: [1, 1],
          });
          if (!result.canceled && result.assets[0]) {
            const compressed = await compressAvatar(result.assets[0].uri);
            await doUploadAvatar(compressed);
          }
        },
      },
      { text: 'Отмена', style: 'cancel' },
    ]);
  };

  const doUploadAvatar = async (uri: string) => {
    setAvatarUploading(true);
    try {
      const url = await uploadAvatar(uri);
      const updated = await updateProfile({ avatarUrl: url });
      setUser(updated);
    } catch (err) {
      Alert.alert('Ошибка', getErrorMessage(err));
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Выход', 'Вы уверены, что хотите выйти?', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Выйти',
        style: 'destructive',
        onPress: () => logout(),
      },
    ]);
  };

  const handleCancelEdit = () => {
    setFirstName(user?.firstName ?? '');
    setLastName(user?.lastName ?? '');
    setBio(user?.bio ?? '');
    setEditing(false);
  };

  const roleLabels: Record<string, string> = {
    owner: '👑 Владелец',
    moderator: '🛡 Модератор',
    member: '🐝 Участник',
  };

  if (!user) return null;

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.bgPanel }]}>
      <ScrollView
        style={styles.container}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        {/* Шапка профиля */}
        <View style={[styles.header, { backgroundColor: colors.bg, borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={handleAvatarPress} activeOpacity={0.8}>
            {avatarUploading ? (
              <View style={[styles.avatarPlaceholder, { backgroundColor: colors.honey }]}>
                <ActivityIndicator color="#fff" />
              </View>
            ) : (
              <Avatar
                uri={user.avatarUrl}
                firstName={user.firstName}
                lastName={user.lastName}
                size={110}
              />
            )}
            {editing && (
              <View style={[styles.avatarEditBadge, { backgroundColor: colors.honey }]}>
                <Ionicons name="camera" size={18} color="#fff" />
              </View>
            )}
          </TouchableOpacity>

          <Text style={[styles.roleLabel, { color: colors.honey }]}>
            {roleLabels[user.role] ?? '🐝 Участник'}
          </Text>
          <Text style={[styles.emailText, { color: colors.textMuted }]}>{user.email}</Text>
          <Text style={[styles.memberSince, { color: colors.textMuted }]}>
            Участник с{' '}
            {new Date(user.createdAt).toLocaleDateString('ru-RU', {
              month: 'long',
              year: 'numeric',
            })}
          </Text>
        </View>

        {/* Форма редактирования / просмотр профиля */}
        <View style={[styles.section, { backgroundColor: colors.bg, borderColor: colors.border }]}>
          {editing ? (
            <>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Редактирование профиля</Text>

              <Text style={[styles.label, { color: colors.textMuted }]}>Имя</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.bgInput, color: colors.text, borderColor: colors.border }]}
                value={firstName}
                onChangeText={setFirstName}
                placeholder="Имя"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="words"
              />

              <Text style={[styles.label, { color: colors.textMuted }]}>Фамилия</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.bgInput, color: colors.text, borderColor: colors.border }]}
                value={lastName}
                onChangeText={setLastName}
                placeholder="Фамилия"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="words"
              />

              <Text style={[styles.label, { color: colors.textMuted }]}>О себе</Text>
              <TextInput
                style={[styles.input, styles.bioInput, { backgroundColor: colors.bgInput, color: colors.text, borderColor: colors.border }]}
                value={bio}
                onChangeText={setBio}
                placeholder="Расскажите о себе и вашей пасеке..."
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={3}
                maxLength={500}
              />

              <View style={styles.buttonRow}>
                <TouchableOpacity
                  style={[styles.cancelButton, { borderColor: colors.border, backgroundColor: colors.bg }]}
                  onPress={handleCancelEdit}
                  disabled={updateMutation.isPending}
                >
                  <Text style={[styles.cancelButtonText, { color: colors.textMuted }]}>Отмена</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.saveButton, { backgroundColor: colors.honey }, updateMutation.isPending && { opacity: 0.6 }]}
                  onPress={() => updateMutation.mutate()}
                  disabled={updateMutation.isPending}
                >
                  {updateMutation.isPending ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text style={styles.saveButtonText}>Сохранить</Text>
                  )}
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <View style={styles.profileRow}>
              <View style={styles.profileTextBlock}>
                <Text style={[styles.fullName, { color: colors.text }]}>
                  {user.firstName} {user.lastName}
                </Text>
                {user.bio ? (
                  <Text style={[styles.bioText, { color: colors.textMuted }]}>{user.bio}</Text>
                ) : (
                  <Text style={[styles.noBioText, { color: colors.textMuted }]}>Нет информации о себе</Text>
                )}
              </View>
              <TouchableOpacity
                style={[styles.editButton, { backgroundColor: colors.honeyLight }]}
                onPress={() => setEditing(true)}
              >
                <Ionicons name="pencil" size={18} color={colors.honey} />
                <Text style={[styles.editButtonText, { color: colors.honey }]}>Изменить</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Настройки темы */}
        <View style={[styles.section, { backgroundColor: colors.bg, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Оформление</Text>
          <View style={styles.themeRow}>
            <View style={styles.themeLabel}>
              <Ionicons
                name={isDark ? 'moon' : 'sunny'}
                size={24}
                color={colors.honey}
                style={styles.themeIcon}
              />
              <Text style={[styles.themeText, { color: colors.text }]}>
                {isDark ? 'Тёмная тема' : 'Светлая тема'}
              </Text>
            </View>
            <Switch
              value={isDark}
              onValueChange={toggleTheme}
              trackColor={{ false: colors.border, true: colors.honey }}
              thumbColor={isDark ? colors.honeyDark : '#fff'}
            />
          </View>
        </View>

        {/* Заблокированные пользователи */}
        {blockedUsers && blockedUsers.length > 0 && (
          <View style={[styles.section, { backgroundColor: colors.bg, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Заблокированные</Text>
            {blockedUsers.map((blocked) => (
              <View key={blocked.id} style={[styles.blockedRow, { borderBottomColor: colors.border }]}>
                <Avatar
                  uri={blocked.avatarUrl}
                  firstName={blocked.firstName}
                  lastName={blocked.lastName}
                  size={40}
                />
                <Text style={[styles.blockedName, { color: colors.text }]}>
                  {blocked.firstName} {blocked.lastName}
                </Text>
                <TouchableOpacity
                  style={[styles.unblockButton, { backgroundColor: colors.bgInput, borderColor: colors.border }]}
                  onPress={() => handleUnblock(blocked)}
                >
                  <Text style={[styles.unblockText, { color: colors.success }]}>Разблокировать</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* Админ-панель (только для owner/moderator) */}
        {(user.role === 'owner' || user.role === 'moderator') && (
          <View style={[styles.section, { backgroundColor: colors.bg, borderColor: colors.border }]}>
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={() => navigation.navigate('Admin' as any)}
            >
              <Ionicons name="shield-checkmark-outline" size={24} color={colors.honey} />
              <Text style={[styles.logoutText, { color: colors.honey }]}>Админ-панель</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Правовая информация */}
        <View style={[styles.section, { backgroundColor: colors.bg, borderColor: colors.border }]}>
          <TouchableOpacity
            style={styles.logoutButton}
            onPress={() => navigation.navigate('Legal' as any)}
          >
            <Ionicons name="document-text-outline" size={24} color={colors.textMuted} />
            <Text style={[styles.logoutText, { color: colors.text }]}>Условия и конфиденциальность</Text>
          </TouchableOpacity>
        </View>

        {/* Выход */}
        <View style={[styles.section, { backgroundColor: colors.bg, borderColor: colors.border }]}>
          <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
            <Ionicons name="log-out-outline" size={24} color={colors.error} />
            <Text style={[styles.logoutText, { color: colors.error }]}>Выйти из аккаунта</Text>
          </TouchableOpacity>
        </View>

        {/* Удаление аккаунта (не для owner) */}
        {user.role !== 'owner' && (
          <View style={[styles.section, { backgroundColor: colors.bg, borderColor: colors.border }]}>
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={() => {
                Alert.alert(
                  'Удаление аккаунта',
                  'Вы уверены? Это действие нельзя отменить. Все данные будут удалены.',
                  [
                    { text: 'Отмена', style: 'cancel' },
                    {
                      text: 'Удалить навсегда',
                      style: 'destructive',
                      onPress: () => {
                        Alert.alert(
                          'Последнее предупреждение',
                          'Аккаунт будет удалён безвозвратно. Вы точно хотите продолжить?',
                          [
                            { text: 'Нет, оставить', style: 'cancel' },
                            {
                              text: 'Удалить',
                              style: 'destructive',
                              onPress: async () => {
                                try {
                                  await deleteAccount();
                                  Alert.alert('Готово', 'Аккаунт удалён');
                                  logout();
                                } catch (err) {
                                  Alert.alert('Ошибка', getErrorMessage(err));
                                }
                              },
                            },
                          ]
                        );
                      },
                    },
                  ]
                );
              }}
            >
              <Ionicons name="trash-outline" size={24} color="#c62828" />
              <Text style={[styles.logoutText, { color: '#c62828' }]}>Удалить аккаунт</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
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
  header: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderBottomWidth: 1,
  },
  avatarPlaceholder: {
    width: 110,
    height: 110,
    borderRadius: 55,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEditBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  roleLabel: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 14,
  },
  emailText: {
    fontSize: 15,
    marginTop: 6,
  },
  memberSince: {
    fontSize: 14,
    marginTop: 4,
  },
  section: {
    marginTop: 12,
    padding: 22,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 18,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 14,
  },
  input: {
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    fontSize: 16,
    borderWidth: 1,
  },
  bioInput: {
    minHeight: 90,
    textAlignVertical: 'top',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 22,
  },
  cancelButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  saveButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  profileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  profileTextBlock: {
    flex: 1,
    marginRight: 12,
  },
  fullName: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 6,
  },
  bioText: {
    fontSize: 16,
    lineHeight: 22,
  },
  noBioText: {
    fontSize: 16,
    fontStyle: 'italic',
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 22,
  },
  editButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  themeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  themeLabel: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  themeIcon: {
    marginRight: 12,
  },
  themeText: {
    fontSize: 17,
    fontWeight: '500',
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  logoutText: {
    fontSize: 18,
    fontWeight: '500',
  },
  blockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  blockedName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
  },
  unblockButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  unblockText: {
    fontSize: 13,
    fontWeight: '600',
  },
});

export default ProfileScreen;
