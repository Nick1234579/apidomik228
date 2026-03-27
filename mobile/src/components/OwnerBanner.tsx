import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { apiClient } from '../api/client';
import { getOrCreateDirect } from '../api/chats';
import Avatar from './Avatar';
import { useTheme } from '../theme/useTheme';
import type { RootStackParamList } from '../navigation/AppNavigator';

interface OwnerInfo {
  id: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  bio?: string;
}

const OwnerBanner: React.FC = () => {
  const { colors } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const { data: owner } = useQuery<OwnerInfo>({
    queryKey: ['owner'],
    queryFn: async () => {
      const res = await apiClient.get<{ ok: boolean; data: OwnerInfo }>('/api/users/owner');
      return res.data.data;
    },
    staleTime: 60_000,
  });

  if (!owner) return null;

  const handleWrite = async () => {
    try {
      const { id: chatId } = await getOrCreateDirect(owner.id);
      navigation.navigate('DMChat', {
        chatId,
        userId: owner.id,
        userName: `${owner.firstName} ${owner.lastName}`,
      });
    } catch {}
  };

  return (
    <View style={[styles.banner, { backgroundColor: colors.honeyLight, borderBottomColor: colors.border }]}>
      <Text style={styles.crown}>👑</Text>
      <Avatar
        uri={owner.avatarUrl ?? null}
        firstName={owner.firstName}
        lastName={owner.lastName}
        size={40}
      />
      <View style={styles.info}>
        <Text style={[styles.title, { color: colors.textMuted }]}>Администратор</Text>
        <Text style={[styles.name, { color: colors.text }]}>{owner.firstName} {owner.lastName}</Text>
      </View>
      <TouchableOpacity onPress={handleWrite} style={[styles.btn, { backgroundColor: colors.honey }]}>
        <Text style={styles.btnText}>✉️ Написать</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  crown: { fontSize: 20 },
  info: { flex: 1 },
  title: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.3 },
  name: { fontSize: 15, fontWeight: '600' },
  btn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 18,
  },
  btnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});

export default React.memo(OwnerBanner);
