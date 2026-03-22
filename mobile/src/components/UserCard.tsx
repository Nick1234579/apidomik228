import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Avatar from './Avatar';
import { useTheme } from '../theme/useTheme';
import type { User } from '../api/auth';

interface UserCardProps {
  user: User;
  onPress: () => void;
  rightElement?: React.ReactNode;
}

const roleLabels: Record<string, string> = {
  owner: '👑 Владелец',
  moderator: '🛡 Модератор',
  member: '🐝 Участник',
};

const UserCard: React.FC<UserCardProps> = ({ user, onPress, rightElement }) => {
  const { colors } = useTheme();

  return (
    <TouchableOpacity
      style={[
        styles.container,
        { backgroundColor: colors.bg, borderBottomColor: colors.border },
      ]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Avatar
        uri={user.avatarUrl}
        firstName={user.firstName}
        lastName={user.lastName}
        size={48}
      />
      <View style={styles.info}>
        <Text style={[styles.name, { color: colors.text }]}>
          {user.firstName} {user.lastName}
        </Text>
        <Text style={[styles.role, { color: colors.honey }]}>
          {roleLabels[user.role] ?? '🐝 Участник'}
        </Text>
        {user.bio ? (
          <Text style={[styles.bio, { color: colors.textMuted }]} numberOfLines={1}>
            {user.bio}
          </Text>
        ) : null}
      </View>
      {rightElement && <View style={styles.right}>{rightElement}</View>}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  info: {
    flex: 1,
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
  },
  role: {
    fontSize: 12,
    marginTop: 1,
    fontWeight: '500',
  },
  bio: {
    fontSize: 12,
    marginTop: 2,
  },
  right: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default UserCard;
