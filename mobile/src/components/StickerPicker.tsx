import React, { useState } from 'react';
import {
  View,
  Modal,
  TouchableOpacity,
  Image,
  Text,
  StyleSheet,
  ActivityIndicator,
  Alert,
  FlatList,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { API_BASE_URL } from '../config';
import { uploadImageFromBlob } from '../api/messages';
import { useTheme } from '../theme/useTheme';

const STICKER_COUNT = 13;

interface StickerPickerProps {
  visible: boolean;
  onClose: () => void;
  onStickerSend: (imageUrl: string) => Promise<void>;
}

interface StickerItem {
  id: number;
  url: string;
  filename: string;
}

const stickers: StickerItem[] = Array.from({ length: STICKER_COUNT }, (_, i) => ({
  id: i + 1,
  url: `${API_BASE_URL}/brand/sticker${i + 1}.jpg`,
  filename: `sticker${i + 1}.jpg`,
}));

const StickerPicker: React.FC<StickerPickerProps> = ({ visible, onClose, onStickerSend }) => {
  const { colors } = useTheme();
  const [sendingId, setSendingId] = useState<number | null>(null);

  const handleStickerPress = async (sticker: StickerItem) => {
    if (sendingId !== null) return;
    setSendingId(sticker.id);
    try {
      // Загружаем стикер как blob и отправляем
      const response = await fetch(sticker.url);
      if (!response.ok) throw new Error('Не удалось загрузить стикер');
      const blob = await response.blob();
      const uploadedUrl = await uploadImageFromBlob(blob, sticker.filename);
      await onStickerSend(uploadedUrl);
      onClose();
    } catch {
      Alert.alert('Ошибка', 'Не удалось отправить стикер');
    } finally {
      setSendingId(null);
    }
  };

  const renderSticker = ({ item }: { item: StickerItem }) => {
    const isSending = sendingId === item.id;
    return (
      <TouchableOpacity
        style={[
          styles.stickerCell,
          { backgroundColor: colors.honeyLight, borderColor: colors.honey },
          isSending && styles.stickerCellActive,
        ]}
        onPress={() => handleStickerPress(item)}
        disabled={sendingId !== null}
        activeOpacity={0.7}
      >
        {isSending ? (
          <ActivityIndicator color={colors.honey} size="small" />
        ) : (
          <Image
            source={{ uri: item.url }}
            style={styles.stickerImage}
            resizeMode="contain"
            defaultSource={require('../../assets/icon.png')}
          />
        )}
        <Text style={[styles.stickerLabel, { color: colors.textMuted }]}>
          {`Стикер ${item.id}`}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableOpacity style={styles.overlay} onPress={onClose} activeOpacity={1}>
        <TouchableOpacity
          style={[styles.panel, { backgroundColor: colors.bg, borderTopColor: colors.border }]}
          activeOpacity={1}
        >
          {/* Заголовок */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.title, { color: colors.text }]}>🍯 Стикеры</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Сетка стикеров */}
          <FlatList
            data={stickers}
            keyExtractor={(item) => String(item.id)}
            renderItem={renderSticker}
            numColumns={3}
            contentContainerStyle={styles.grid}
            columnWrapperStyle={styles.row}
            scrollEnabled={true}
            style={{ maxHeight: 340 }}
          />

          <Text style={[styles.hint, { color: colors.textMuted }]}>
            Нажмите на стикер, чтобы отправить
          </Text>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  panel: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  closeBtn: {
    padding: 4,
  },
  grid: {
    paddingHorizontal: 12,
    paddingTop: 16,
  },
  row: {
    justifyContent: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  stickerCell: {
    width: 100,
    height: 100,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  stickerCellActive: {
    opacity: 0.6,
  },
  stickerImage: {
    width: 72,
    height: 72,
  },
  stickerLabel: {
    fontSize: 10,
    marginTop: 2,
    textAlign: 'center',
  },
  hint: {
    textAlign: 'center',
    fontSize: 12,
    marginTop: 8,
    paddingHorizontal: 20,
  },
});

export default StickerPicker;
