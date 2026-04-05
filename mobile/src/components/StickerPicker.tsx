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
  type ImageSourcePropType,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system';
import { uploadImage } from '../api/messages';
import { useTheme } from '../theme/useTheme';

interface StickerItem {
  id: number;
  source: ImageSourcePropType;
  module: number;
}

const stickers: StickerItem[] = [
  { id: 1, source: require('../../assets/stickers/sticker1.jpg'), module: require('../../assets/stickers/sticker1.jpg') },
  { id: 2, source: require('../../assets/stickers/sticker2.jpg'), module: require('../../assets/stickers/sticker2.jpg') },
  { id: 3, source: require('../../assets/stickers/sticker3.jpg'), module: require('../../assets/stickers/sticker3.jpg') },
  { id: 4, source: require('../../assets/stickers/sticker4.jpg'), module: require('../../assets/stickers/sticker4.jpg') },
  { id: 5, source: require('../../assets/stickers/sticker5.jpg'), module: require('../../assets/stickers/sticker5.jpg') },
  { id: 7, source: require('../../assets/stickers/sticker7.jpg'), module: require('../../assets/stickers/sticker7.jpg') },
  { id: 8, source: require('../../assets/stickers/sticker8.jpg'), module: require('../../assets/stickers/sticker8.jpg') },
  { id: 9, source: require('../../assets/stickers/sticker9.jpg'), module: require('../../assets/stickers/sticker9.jpg') },
  { id: 11, source: require('../../assets/stickers/sticker11.jpg'), module: require('../../assets/stickers/sticker11.jpg') },
  { id: 12, source: require('../../assets/stickers/sticker12.jpg'), module: require('../../assets/stickers/sticker12.jpg') },
  { id: 13, source: require('../../assets/stickers/sticker13.jpg'), module: require('../../assets/stickers/sticker13.jpg') },
];

interface StickerPickerProps {
  visible: boolean;
  onClose: () => void;
  onStickerSend: (imageUrl: string) => Promise<void>;
}

async function getStickerLocalUri(sticker: StickerItem): Promise<string> {
  // Try expo-asset first
  const asset = Asset.fromModule(sticker.module);
  await asset.downloadAsync();

  if (asset.localUri) {
    return asset.localUri;
  }

  // Fallback: resolve asset source and download to cache
  const resolved = Image.resolveAssetSource(sticker.module);
  if (!resolved?.uri) {
    throw new Error('Не удалось получить URI стикера');
  }

  const cacheDir = FileSystem.cacheDirectory ?? '';
  const localPath = `${cacheDir}sticker_${sticker.id}.jpg`;

  const fileInfo = await FileSystem.getInfoAsync(localPath);
  if (fileInfo.exists) {
    return localPath;
  }

  const downloadResult = await FileSystem.downloadAsync(resolved.uri, localPath);
  return downloadResult.uri;
}

const StickerPicker: React.FC<StickerPickerProps> = ({ visible, onClose, onStickerSend }) => {
  const { colors } = useTheme();
  const [sendingId, setSendingId] = useState<number | null>(null);

  const handleStickerPress = async (sticker: StickerItem) => {
    if (sendingId !== null) return;
    setSendingId(sticker.id);
    try {
      const localUri = await getStickerLocalUri(sticker);
      const uploadedUrl = await uploadImage(localUri);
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
            source={item.source}
            style={styles.stickerImage}
            resizeMode="contain"
          />
        )}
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
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.title, { color: colors.text }]}>🍯 Стикеры</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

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
    padding: 8,
  },
  grid: {
    paddingHorizontal: 14,
    paddingTop: 16,
  },
  row: {
    justifyContent: 'flex-start',
    gap: 12,
    marginBottom: 12,
  },
  stickerCell: {
    width: 110,
    height: 110,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  stickerCellActive: {
    opacity: 0.6,
  },
  stickerImage: {
    width: 94,
    height: 94,
    borderRadius: 12,
  },
  hint: {
    textAlign: 'center',
    fontSize: 13,
    marginTop: 10,
    paddingHorizontal: 20,
  },
});

export default StickerPicker;
