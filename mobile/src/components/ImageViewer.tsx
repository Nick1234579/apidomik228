import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Dimensions,
  Alert,
  Platform,
  ActivityIndicator,
  Text,
  StatusBar,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

interface ImageViewerProps {
  uri: string | null;
  onClose: () => void;
}

async function downloadToCache(uri: string): Promise<string> {
  if (uri.startsWith('file://') || uri.startsWith('/')) {
    return uri;
  }

  const ext = uri.match(/\.(png|gif|webp)/i)?.[1] ?? 'jpg';
  const filename = `apidome_${Date.now()}.${ext}`;
  const localUri = `${FileSystem.cacheDirectory}${filename}`;

  const result = await FileSystem.downloadAsync(uri, localUri);
  if (result.status !== 200) {
    throw new Error(`Download failed: ${result.status}`);
  }
  return result.uri;
}

const ImageViewer: React.FC<ImageViewerProps> = ({ uri, onClose }) => {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);

  useEffect(() => {
    if (uri) {
      setSaved(false);
      MediaLibrary.getPermissionsAsync(true, ['photo']).then(({ status, accessPrivileges }) => {
        setPermissionGranted(status === 'granted' || accessPrivileges === 'limited');
      });
    }
  }, [uri]);

  const ensurePermission = useCallback(async (): Promise<boolean> => {
    if (permissionGranted) return true;

    const { status, accessPrivileges } = await MediaLibrary.requestPermissionsAsync(true, ['photo']);
    const ok = status === 'granted' || accessPrivileges === 'limited';
    setPermissionGranted(ok);

    if (!ok) {
      Alert.alert(
        'Доступ к галерее',
        'Чтобы сохранять фото, разрешите доступ к медиатеке в настройках устройства.',
        [{ text: 'Понятно' }]
      );
    }
    return ok;
  }, [permissionGranted]);

  if (!uri) return null;

  const handleSave = async () => {
    if (saving || saved) return;
    setSaving(true);
    try {
      const localUri = await downloadToCache(uri);
      // Пытаемся через MediaLibrary (работает в dev/prod build)
      try {
        const hasPermission = await ensurePermission();
        if (hasPermission) {
          await MediaLibrary.saveToLibraryAsync(localUri);
          setSaved(true);
          setTimeout(() => setSaved(false), 3000);
          return;
        }
      } catch {
        // Фоллбэк ниже (Expo Go ограничения)
      }
      // Фоллбэк: системный share-sheet — пользователь сам сохранит
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(localUri, { dialogTitle: 'Сохранить изображение' });
      } else {
        Alert.alert('Ошибка', 'Сохранение недоступно на этом устройстве');
      }
    } catch (e: any) {
      Alert.alert('Ошибка', e?.message ?? 'Не удалось сохранить');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={!!uri} transparent animationType="fade" onRequestClose={onClose}>
      <StatusBar barStyle="light-content" />
      <View style={styles.container}>
        {/* Top bar — close */}
        <View style={styles.topBar}>
          <View style={{ flex: 1 }} />
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={28} color="#fff" />
          </TouchableOpacity>
        </View>

        {/* Image */}
        <Image source={{ uri }} cachePolicy="disk" style={styles.image} contentFit="contain" />

        {/* Bottom — save to gallery */}
        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={[styles.actionBtn, saved && styles.actionBtnDone]}
            onPress={handleSave}
            disabled={saving || saved}
            activeOpacity={0.7}
          >
            {saving ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : saved ? (
              <>
                <Ionicons name="checkmark-circle" size={20} color="#4ade80" />
                <Text style={[styles.actionText, { color: '#4ade80' }]}>Сохранено</Text>
              </>
            ) : (
              <>
                <Ionicons name="download-outline" size={20} color="#fff" />
                <Text style={styles.actionText}>Сохранить в галерею</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  topBar: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 54 : 30,
    left: 0,
    right: 0,
    flexDirection: 'row',
    paddingHorizontal: 16,
    zIndex: 10,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: SCREEN_W,
    height: SCREEN_H * 0.75,
  },
  bottomBar: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 40 : 60,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 28,
    justifyContent: 'center',
  },
  actionBtnDone: {
    backgroundColor: 'rgba(74, 222, 128, 0.2)',
  },
  actionText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
  },
});

export default React.memo(ImageViewer);
