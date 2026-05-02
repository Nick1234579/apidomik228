import React, { useState, useRef, useImperativeHandle, forwardRef } from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Text,
  ActivityIndicator,
  Alert,
  Keyboard,
  Platform,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../theme/useTheme';
import type { Message } from '../api/messages';
import EmojiPicker from './EmojiPicker';
import ImageMicroPreview from './ImageMicroPreview';
import { compressImage } from '../utils/compressImage';
import { encodeImageWithCaption, parseImageContent } from '../utils/imageCaption';

export interface MessageInputHandle {
  setText: (text: string) => void;
  focus: () => void;
  clear: () => void;
}

interface MessageInputProps {
  onSend: (content: string, type?: 'text' | 'image') => Promise<void>;
  onUploadImage: (uri: string) => Promise<string>;
  accentColor?: string;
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
      accentColor,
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
    const [emojiPickerVisible, setEmojiPickerVisible] = useState(false);
    const [showAttachMenu, setShowAttachMenu] = useState(false);
    const [pendingImage, setPendingImage] = useState<string | null>(null); // URI выбранной фотки до отправки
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

      // Отправка фото с подписью (одним сообщением — caption внутри баббла, как в ТГ)
      if (pendingImage) {
        if (sending || uploading) return;
        setUploading(true);
        try {
          const compressed = await compressImage(pendingImage);
          const url = await onUploadImage(compressed);
          const encoded = encodeImageWithCaption(url, trimmed);
          await onSend(encoded, 'image');
          setText('');
          setPendingImage(null);
        } catch {
          Alert.alert('Ошибка', 'Не удалось загрузить изображение');
        } finally {
          setUploading(false);
        }
        return;
      }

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
      setShowAttachMenu(false);
      const permResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permResult.granted) {
        Alert.alert('Нет доступа', 'Разрешите доступ к галерее в настройках');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.6,
        allowsEditing: false,
      });

      if (result.canceled || !result.assets[0]) return;
      setPendingImage(result.assets[0].uri);
      // Сразу даём возможность ввести подпись
      setTimeout(() => inputRef.current?.focus(), 100);
    };

    const handleCamera = async () => {
      setShowAttachMenu(false);
      const permResult = await ImagePicker.requestCameraPermissionsAsync();
      if (!permResult.granted) {
        Alert.alert('Нет доступа', 'Разрешите доступ к камере в настройках');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        quality: 0.6,
        allowsEditing: false,
      });

      if (result.canceled || !result.assets[0]) return;
      setPendingImage(result.assets[0].uri);
      setTimeout(() => inputRef.current?.focus(), 100);
    };

    const handleTextChange = (val: string) => {
      setText(val);
      if (onTyping && val.length > 0) {
        onTyping();
      }
    };

    const handleAttachPress = () => {
      Keyboard.dismiss();
      setShowAttachMenu(!showAttachMenu);
    };

    const canSend = (text.trim().length > 0 || pendingImage !== null) && !sending && !uploading;
    const isDisabled = uploading || sending;
    const accent = accentColor ?? colors.honey;

    return (
      <View style={[styles.wrapper, { backgroundColor: colors.bg }]}>
        {/* Режим редактирования */}
        {editingMessage && (
          <View style={[styles.editBar, { backgroundColor: colors.honeyLight, borderLeftColor: accent }]}>
            <Ionicons name="pencil" size={14} color={accent} style={styles.editIcon} />
            <View style={styles.editInfo}>
              <Text style={[styles.editTitle, { color: accent }]}>Редактирование</Text>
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
            <View style={[styles.replyLine, { backgroundColor: accent }]} />
            <View style={styles.replyInfo}>
              <Text style={[styles.replyTitle, { color: accent }]}>
                Ответ: {replyTo.sender?.firstName} {replyTo.sender?.lastName}
              </Text>
              {replyTo.type === 'image' ? (
                <View style={styles.replyPreviewRow}>
                  <ImageMicroPreview uri={parseImageContent(replyTo.content).url} size={32} borderRadius={6} />
                  <Text style={[styles.replyPreview, styles.replyPreviewFlex, { color: colors.textMuted }]} numberOfLines={2}>
                    {parseImageContent(replyTo.content).caption?.trim() || 'Фото'}
                  </Text>
                </View>
              ) : (
                <Text style={[styles.replyPreview, { color: colors.textMuted }]} numberOfLines={1}>
                  {replyTo.content}
                </Text>
              )}
            </View>
            <TouchableOpacity onPress={onCancelReply} style={styles.replyClose}>
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        )}

        {/* Превью выбранной фотографии (до отправки) */}
        {pendingImage && (
          <View style={[styles.imagePreviewBar, { backgroundColor: colors.honeyLight }]}>
            <Image
              source={{ uri: pendingImage }}
              style={styles.imagePreviewThumb}
              cachePolicy="memory"
            />
            <View style={styles.imagePreviewInfo}>
              <Text style={[styles.imagePreviewTitle, { color: accent }]}>Фото</Text>
              <Text style={[styles.imagePreviewHint, { color: colors.textMuted }]} numberOfLines={1}>
                Добавьте подпись или нажмите отправить
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setPendingImage(null)}
              style={styles.replyClose}
              disabled={isDisabled}
            >
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        )}

        {/* Меню вложений */}
        {showAttachMenu && (
          <View style={[styles.attachMenu, { backgroundColor: colors.bgPanel, borderTopColor: colors.border }]}>
            <TouchableOpacity style={styles.attachOption} onPress={handleImagePick} disabled={isDisabled}>
              <View style={[styles.attachIconCircle, { backgroundColor: '#4A90D9' }]}>
                <Ionicons name="image" size={22} color="#fff" />
              </View>
              <Text style={[styles.attachLabel, { color: colors.text }]}>Галерея</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachOption} onPress={handleCamera} disabled={isDisabled}>
              <View style={[styles.attachIconCircle, { backgroundColor: '#E53E3E' }]}>
                <Ionicons name="camera" size={22} color="#fff" />
              </View>
              <Text style={[styles.attachLabel, { color: colors.text }]}>Камера</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Основная строка ввода */}
        <View style={[styles.row, { borderTopColor: colors.border }]}>
          {/* Скрепка — вложения */}
          <TouchableOpacity
            onPress={handleAttachPress}
            style={styles.sideButton}
            disabled={isDisabled}
          >
            <Ionicons
              name={showAttachMenu ? 'close' : 'attach'}
              size={24}
              color={showAttachMenu ? accent : colors.textMuted}
              style={showAttachMenu ? undefined : { transform: [{ rotate: '-45deg' }] }}
            />
          </TouchableOpacity>

          {/* Поле ввода */}
          <View style={[styles.inputContainer, { backgroundColor: colors.bgInput, borderColor: colors.border }]}>
            <TextInput
              ref={inputRef}
              style={[styles.input, { color: colors.text }]}
              placeholder={editingMessage ? 'Редактировать...' : pendingImage ? 'Подпись (необязательно)' : 'Сообщение'}
              placeholderTextColor={colors.textMuted}
              value={text}
              onChangeText={handleTextChange}
              multiline
              maxLength={4000}
              returnKeyType="default"
              editable={!isDisabled}
              onFocus={() => setShowAttachMenu(false)}
            />

            {/* Стикеры + эмодзи внутри поля справа */}
            {!editingMessage && (
              <>
                <TouchableOpacity
                  onPress={() => {
                    Keyboard.dismiss();
                    setEmojiPickerVisible(true);
                  }}
                  style={styles.inlineButton}
                  disabled={isDisabled}
                >
                  <Ionicons name="happy-outline" size={22} color={colors.textMuted} />
                </TouchableOpacity>
              </>
            )}
          </View>

          {/* Кнопка отправки — всегда справа */}
          {(uploading || sending) ? (
            <View style={[styles.sendButton, { backgroundColor: accent }]}>
              <ActivityIndicator color="#fff" size="small" />
            </View>
          ) : (
            <TouchableOpacity
              style={[
                styles.sendButton,
                { backgroundColor: accent, opacity: canSend ? 1 : 0.45 },
              ]}
              onPress={handleSend}
              disabled={!canSend}
            >
              <Ionicons
                name={editingMessage ? 'checkmark' : 'send'}
                size={20}
                color="#fff"
              />
            </TouchableOpacity>
          )}
        </View>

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
  wrapper: {
    // No border top here — handled by row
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
  replyPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    minWidth: 0,
  },
  replyPreviewFlex: {
    flex: 1,
    minWidth: 0,
  },
  replyClose: {
    padding: 4,
  },
  imagePreviewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
  },
  imagePreviewThumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#00000010',
  },
  imagePreviewInfo: {
    flex: 1,
  },
  imagePreviewTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  imagePreviewHint: {
    fontSize: 12,
    marginTop: 1,
  },
  attachMenu: {
    flexDirection: 'row',
    paddingVertical: 16,
    paddingHorizontal: 20,
    gap: 24,
    borderTopWidth: 1,
  },
  attachOption: {
    alignItems: 'center',
    gap: 6,
  },
  attachIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 4,
    paddingVertical: 6,
    borderTopWidth: 1,
    gap: 2,
  },
  sideButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 8 : 4,
    minHeight: 40,
    maxHeight: 120,
  },
  input: {
    flex: 1,
    fontSize: 16,
    lineHeight: 20,
    paddingVertical: Platform.OS === 'ios' ? 0 : 4,
    maxHeight: 100,
  },
  inlineButton: {
    paddingLeft: 8,
    paddingBottom: Platform.OS === 'ios' ? 0 : 4,
    justifyContent: 'flex-end',
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default MessageInput;
