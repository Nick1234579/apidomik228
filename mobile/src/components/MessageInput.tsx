import React, { useState, useRef, useImperativeHandle, forwardRef } from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Text,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../theme/useTheme';
import type { Message } from '../api/messages';
import StickerPicker from './StickerPicker';
import EmojiPicker from './EmojiPicker';
import { compressImage } from '../utils/compressImage';

export interface MessageInputHandle {
  setText: (text: string) => void;
  focus: () => void;
  clear: () => void;
}

interface MessageInputProps {
  onSend: (content: string, type?: 'text' | 'image') => Promise<void>;
  onUploadImage: (uri: string) => Promise<string>;
  replyTo?: Message | null;
  onCancelReply?: () => void;
  onTyping?: () => void;
  editingMessage?: Message | null;
  onCancelEdit?: () => void;
}

const MessageInput = forwardRef<MessageInputHandle, MessageInputProps>(
  (
    {
      onSend,
      onUploadImage,
      replyTo,
      onCancelReply,
      onTyping,
      editingMessage,
      onCancelEdit,
    },
    ref
  ) => {
    const { colors } = useTheme();
    const [text, setText] = useState('');
    const [sending, setSending] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [stickerPickerVisible, setStickerPickerVisible] = useState(false);
    const [emojiPickerVisible, setEmojiPickerVisible] = useState(false);
    const inputRef = useRef<TextInput>(null);

    useImperativeHandle(ref, () => ({
      setText: (val: string) => {
        setText(val);
      },
      focus: () => {
        inputRef.current?.focus();
      },
      clear: () => {
        setText('');
      },
    }));

    const handleSend = async () => {
      const trimmed = text.trim();
      if (!trimmed || sending) return;

      setSending(true);
      try {
        await onSend(trimmed, 'text');
        setText('');
      } catch {
        Alert.alert('Ошибка', 'Не удалось отправить сообщение');
      } finally {
        setSending(false);
      }
    };

    const handleImagePick = async () => {
      const permResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permResult.granted) {
        Alert.alert('Нет доступа', 'Разрешите доступ к галерее в настройках');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
        allowsEditing: false,
      });

      if (result.canceled || !result.assets[0]) return;

      setUploading(true);
      try {
        const compressed = await compressImage(result.assets[0].uri);
        const url = await onUploadImage(compressed);
        await onSend(url, 'image');
      } catch {
        Alert.alert('Ошибка', 'Не удалось загрузить изображение');
      } finally {
        setUploading(false);
      }
    };

    const handleCamera = async () => {
      const permResult = await ImagePicker.requestCameraPermissionsAsync();
      if (!permResult.granted) {
        Alert.alert('Нет доступа', 'Разрешите доступ к камере в настройках');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        quality: 0.8,
        allowsEditing: false,
      });

      if (result.canceled || !result.assets[0]) return;

      setUploading(true);
      try {
        const compressed = await compressImage(result.assets[0].uri);
        const url = await onUploadImage(compressed);
        await onSend(url, 'image');
      } catch {
        Alert.alert('Ошибка', 'Не удалось загрузить фото');
      } finally {
        setUploading(false);
      }
    };

    const handleStickerSend = async (imageUrl: string) => {
      await onSend(imageUrl, 'image');
    };

    const handleTextChange = (val: string) => {
      setText(val);
      if (onTyping && val.length > 0) {
        onTyping();
      }
    };

    const canSend = text.trim().length > 0 && !sending;
    const isDisabled = uploading || sending;

    return (
      <View style={[styles.container, { backgroundColor: colors.bg, borderTopColor: colors.border }]}>
        {/* Режим редактирования */}
        {editingMessage && (
          <View style={[styles.editBar, { backgroundColor: colors.honeyLight, borderLeftColor: colors.honey }]}>
            <Ionicons name="pencil" size={14} color={colors.honey} style={styles.editIcon} />
            <View style={styles.editInfo}>
              <Text style={[styles.editTitle, { color: colors.honey }]}>Редактирование</Text>
              <Text style={[styles.editPreview, { color: colors.textMuted }]} numberOfLines={1}>
                {editingMessage.content}
              </Text>
            </View>
            <TouchableOpacity onPress={onCancelEdit} style={styles.editClose}>
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        )}

        {/* Режим ответа */}
        {!editingMessage && replyTo && (
          <View style={[styles.replyBar, { backgroundColor: colors.honeyLight }]}>
            <View style={[styles.replyLine, { backgroundColor: colors.honey }]} />
            <View style={styles.replyInfo}>
              <Text style={[styles.replyTitle, { color: colors.honey }]}>
                Ответ: {replyTo.sender?.firstName} {replyTo.sender?.lastName}
              </Text>
              <Text style={[styles.replyPreview, { color: colors.textMuted }]} numberOfLines={1}>
                {replyTo.type === 'image' ? 'Изображение' : replyTo.content}
              </Text>
            </View>
            <TouchableOpacity onPress={onCancelReply} style={styles.replyClose}>
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.row}>
          {/* Кнопка галереи */}
          <TouchableOpacity
            onPress={handleImagePick}
            style={styles.iconButton}
            disabled={isDisabled}
          >
            <Ionicons name="image-outline" size={28} color={colors.textMuted} />
          </TouchableOpacity>

          {/* Кнопка камеры */}
          <TouchableOpacity
            onPress={handleCamera}
            style={styles.iconButton}
            disabled={isDisabled}
          >
            <Ionicons name="camera-outline" size={28} color={colors.textMuted} />
          </TouchableOpacity>

          {/* Кнопка стикеров (только вне режима редактирования) */}
          {!editingMessage && (
            <TouchableOpacity
              onPress={() => setStickerPickerVisible(true)}
              style={styles.iconButton}
              disabled={isDisabled}
            >
              <Text style={styles.stickerButtonText}>🐝</Text>
            </TouchableOpacity>
          )}

          {/* Кнопка эмодзи */}
          <TouchableOpacity
            onPress={() => setEmojiPickerVisible(true)}
            style={styles.iconButton}
            disabled={isDisabled}
          >
            <Text style={styles.stickerButtonText}>😀</Text>
          </TouchableOpacity>

          {/* Поле ввода */}
          <TextInput
            ref={inputRef}
            style={[
              styles.input,
              { backgroundColor: colors.bgInput, color: colors.text },
            ]}
            placeholder={editingMessage ? 'Редактировать сообщение...' : 'Сообщение...'}
            placeholderTextColor={colors.textMuted}
            value={text}
            onChangeText={handleTextChange}
            multiline
            maxLength={4000}
            returnKeyType="default"
            editable={!isDisabled}
          />

          {/* Кнопка отправки */}
          {(uploading || sending) ? (
            <View style={[styles.sendButton, { backgroundColor: colors.honey }]}>
              <ActivityIndicator color="#fff" size="small" />
            </View>
          ) : (
            <TouchableOpacity
              style={[
                styles.sendButton,
                { backgroundColor: colors.honey },
                !canSend && { backgroundColor: colors.border },
              ]}
              onPress={handleSend}
              disabled={!canSend}
            >
              <Ionicons
                name={editingMessage ? 'checkmark' : 'send'}
                size={22}
                color="#fff"
              />
            </TouchableOpacity>
          )}
        </View>

        {/* Пикер стикеров */}
        <StickerPicker
          visible={stickerPickerVisible}
          onClose={() => setStickerPickerVisible(false)}
          onStickerSend={handleStickerSend}
        />

        {/* Пикер эмодзи */}
        <EmojiPicker
          visible={emojiPickerVisible}
          onClose={() => setEmojiPickerVisible(false)}
          onSelect={(emoji) => setText((prev) => prev + emoji)}
        />
      </View>
    );
  }
);

MessageInput.displayName = 'MessageInput';

const styles = StyleSheet.create({
  container: {
    borderTopWidth: 1,
  },
  editBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderLeftWidth: 3,
  },
  editIcon: {
    marginRight: 6,
  },
  editInfo: {
    flex: 1,
  },
  editTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  editPreview: {
    fontSize: 12,
    marginTop: 1,
  },
  editClose: {
    padding: 4,
  },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  replyLine: {
    width: 3,
    height: '100%',
    borderRadius: 2,
    marginRight: 8,
  },
  replyInfo: {
    flex: 1,
  },
  replyTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  replyPreview: {
    fontSize: 12,
    marginTop: 1,
  },
  replyClose: {
    padding: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 6,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  stickerButtonText: {
    fontSize: 26,
  },
  input: {
    flex: 1,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 16,
    maxHeight: 120,
    minHeight: 44,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default MessageInput;
