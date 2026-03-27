import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Modal,
  SafeAreaView,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import dayjs from 'dayjs';
import 'dayjs/locale/ru';
import { searchMessages } from '../api/messages';
import Avatar from './Avatar';
import { useTheme } from '../theme/useTheme';

dayjs.locale('ru');

interface ChatSearchBarProps {
  chatId: string;
  visible: boolean;
  onClose: () => void;
  onJump?: (messageId: string) => void;
}

const ChatSearchBar: React.FC<ChatSearchBarProps> = ({ chatId, visible, onClose, onJump }) => {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');

  const { data: results = [], isFetching } = useQuery({
    queryKey: ['search', chatId, query],
    queryFn: () => searchMessages(query, chatId),
    enabled: query.length >= 2,
    staleTime: 10_000,
  });

  const handleSelect = (messageId: string) => {
    onClose();
    setQuery('');
    // Даём модалу закрыться, потом прыгаем к сообщению
    setTimeout(() => {
      onJump?.(messageId);
    }, 400);
  };

  const renderResult = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={[styles.resultItem, { borderBottomColor: colors.border }]}
      onPress={() => handleSelect(item.id)}
      activeOpacity={0.7}
    >
      <Avatar
        uri={item.senderAvatarUrl ?? item.sender?.avatarUrl}
        firstName={item.senderFirstName ?? item.sender?.firstName}
        lastName={item.senderLastName ?? item.sender?.lastName}
        size={42}
      />
      <View style={styles.resultBody}>
        <View style={styles.resultMeta}>
          <Text style={[styles.resultName, { color: colors.text }]} numberOfLines={1}>
            {item.senderFirstName ?? item.sender?.firstName} {item.senderLastName ?? item.sender?.lastName}
          </Text>
          <Text style={[styles.resultTime, { color: colors.textMuted }]}>
            {dayjs(item.createdAt).format('D MMM, HH:mm')}
          </Text>
        </View>
        <Text style={[styles.resultText, { color: colors.textMuted }]} numberOfLines={2}>
          {item.content}
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Ionicons name="search" size={24} color={colors.textMuted} />
          <TextInput
            style={[styles.input, { color: colors.text }]}
            placeholder="Поиск по сообщениям..."
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
          />
          <TouchableOpacity onPress={() => { onClose(); setQuery(''); }} style={styles.closeBtn}>
            <Text style={[styles.closeBtnText, { color: colors.honey }]}>Закрыть</Text>
          </TouchableOpacity>
        </View>

        {query.length < 2 && (
          <View style={styles.hint}>
            <Text style={[styles.hintText, { color: colors.textMuted }]}>
              Введите минимум 2 символа
            </Text>
          </View>
        )}

        {query.length >= 2 && isFetching && (
          <View style={styles.hint}>
            <ActivityIndicator color={colors.honey} />
          </View>
        )}

        {query.length >= 2 && !isFetching && results.length === 0 && (
          <View style={styles.hint}>
            <Text style={[styles.hintText, { color: colors.textMuted }]}>Ничего не найдено</Text>
          </View>
        )}

        <FlatList
          data={results}
          keyExtractor={(item) => item.id}
          renderItem={renderResult}
          keyboardShouldPersistTaps="handled"
        />
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 17,
    paddingVertical: 6,
  },
  closeBtn: { paddingHorizontal: 12, paddingVertical: 8 },
  closeBtnText: { fontSize: 16, fontWeight: '600' },
  hint: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  hintText: { fontSize: 15 },
  resultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  resultBody: { flex: 1 },
  resultMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  resultName: { fontSize: 15, fontWeight: '600', flex: 1, marginRight: 8 },
  resultTime: { fontSize: 12 },
  resultText: { fontSize: 14, lineHeight: 20 },
});

export default React.memo(ChatSearchBar);
