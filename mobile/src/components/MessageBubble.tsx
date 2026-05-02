import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  Dimensions,
} from 'react-native';
import { Image } from 'expo-image';
import Swipeable from 'react-native-gesture-handler/Swipeable';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import dayjs from 'dayjs';
import 'dayjs/locale/ru';
import Avatar from './Avatar';
import ImageMicroPreview from './ImageMicroPreview';
import MessageText from './MessageText';
import { useTheme } from '../theme/useTheme';
import { parseForward, type ForwardedInfo } from '../utils/forwardMessage';
import { parseImageContent } from '../utils/imageCaption';
import type { Message } from '../api/messages';
import type { User } from '../api/auth';

dayjs.locale('ru');

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '🔥', '🐝', '👏', '🙏'];
const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface Reaction {
  emoji: string;
  count: number;
  hasMyReaction: boolean;
}

interface ActionItem {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

interface MessageBubbleProps {
  message: Message;
  currentUser: User;
  readReceipts?: Record<string, string>;
  chatType?: 'direct' | 'group';
  onReply?: (message: Message) => void;
  onDelete?: (messageId: string) => void;
  onEdit?: (message: Message) => void;
  onImagePress?: (url: string) => void;
  onReact?: (messageId: string, emoji: string) => void;
  onForward?: (message: Message) => void;
  onPin?: (messageId: string) => void;
  onReport?: (message: Message) => void;
  onAvatarPress?: (userId: string) => void;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  currentUser,
  readReceipts,
  chatType,
  onReply,
  onDelete,
  onEdit,
  onImagePress,
  onReact,
  onForward,
  onPin,
  onReport,
  onAvatarPress,
}) => {
  const { colors } = useTheme();
  const isOwn = message.senderId === currentUser.id;
  const [menuVisible, setMenuVisible] = useState(false);

  const isRead = (() => {
    if (!isOwn || chatType !== 'direct' || !readReceipts) return false;
    for (const [userId, lastReadAt] of Object.entries(readReceipts)) {
      if (userId !== currentUser.id && lastReadAt) {
        return new Date(message.createdAt) <= new Date(lastReadAt);
      }
    }
    return false;
  })();
  const swipeableRef = useRef<Swipeable>(null);

  if (message.type === 'system') {
    return (
      <View style={styles.systemContainer}>
        <Text style={[styles.systemText, { color: colors.textMuted, backgroundColor: colors.bgPanel }]}>
          {message.content}
        </Text>
      </View>
    );
  }

  const renderSwipeAction = (progress: any) => {
    const scale = progress.interpolate({
      inputRange: [0, 1],
      outputRange: [0.5, 1],
      extrapolate: 'clamp',
    });
    const opacity = progress.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [0, 0.7, 1],
      extrapolate: 'clamp',
    });
    return (
      <Animated.View
        style={[
          styles.swipeAction,
          isOwn ? styles.swipeActionLeft : styles.swipeActionRight,
          { opacity, transform: [{ scale }] },
        ]}
      >
        <Text style={{ fontSize: 22 }}>↩️</Text>
      </Animated.View>
    );
  };

  const handleSwipeOpen = () => {
    swipeableRef.current?.close();
    onReply?.(message);
  };

  const handleLongPress = () => {
    try {
      const Haptics = require('expo-haptics');
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } catch {}
    setMenuVisible(true);
  };

  const closeMenu = () => setMenuVisible(false);

  const handleReaction = (emoji: string) => {
    closeMenu();
    onReact?.(message.id, emoji);
  };

  // Build actions list
  const actions: ActionItem[] = [];

  if (onReply) {
    actions.push({ icon: 'arrow-undo-outline', label: 'Ответить', onPress: () => { closeMenu(); onReply(message); } });
  }

  if (isOwn && onEdit && message.type === 'text') {
    actions.push({ icon: 'create-outline', label: 'Редактировать', onPress: () => { closeMenu(); onEdit(message); } });
  }

  if (message.type === 'text') {
    actions.push({
      icon: 'copy-outline',
      label: 'Копировать',
      onPress: () => { closeMenu(); Clipboard.setStringAsync(message.content).catch(() => {}); },
    });
  }

  if (onForward) {
    actions.push({ icon: 'share-outline', label: 'Переслать', onPress: () => { closeMenu(); onForward(message); } });
  }

  if (onPin) {
    const isMod = currentUser.role === 'owner' || currentUser.role === 'moderator';
    if (isMod) {
      actions.push({
        icon: 'pin-outline',
        label: 'Закрепить',
        onPress: () => { closeMenu(); onPin(message.id); },
      });
    }
  }

  if (!isOwn && onReport) {
    actions.push({
      icon: 'flag-outline',
      label: 'Пожаловаться',
      onPress: () => { closeMenu(); onReport(message); },
    });
  }

  const canDelete = isOwn || currentUser.role === 'owner' || currentUser.role === 'moderator';
  if (canDelete && onDelete) {
    actions.push({
      icon: 'trash-outline',
      label: 'Удалить',
      destructive: true,
      onPress: () => {
        closeMenu();
        Alert.alert('Удалить сообщение', 'Вы уверены?', [
          { text: 'Отмена', style: 'cancel' },
          { text: 'Удалить', style: 'destructive', onPress: () => onDelete(message.id) },
        ]);
      },
    });
  }

  const timeStr = dayjs(message.createdAt).format('HH:mm');
  const wasEdited = !!message.isEdited;

  const ownBubbleStyle = { backgroundColor: colors.ownMessage };
  const otherBubbleStyle = { backgroundColor: colors.otherMessage };

  const reactions: Reaction[] = (message as any).reactions ?? [];

  // Parse forwarded message
  const forwardInfo: ForwardedInfo | null = message.type === 'text' ? parseForward(message.content) : null;
  const isImageLike = message.type === 'image' || forwardInfo?.originalType === 'image';

  const handleReact = (emoji: string) => {
    onReact?.(message.id, emoji);
  };

  const renderForwardHeader = (info: ForwardedInfo) => (
    <View style={[styles.forwardHeader, { borderLeftColor: colors.honey }]}>
      <Text style={[styles.forwardTitle, { color: colors.honey }]}>Переслано</Text>
      <Text style={[styles.forwardFrom, { color: colors.text }]} numberOfLines={1} ellipsizeMode="tail">
        От {info.from}
      </Text>
    </View>
  );

  const bubbleContent = () => {
    // Forwarded image
    if (forwardInfo && forwardInfo.originalType === 'image') {
      const { url: fwdUrl, caption: fwdCaption } = parseImageContent(forwardInfo.content);
      return (
        <View>
          <View style={styles.fwdImageLabel}>
            <Ionicons name="arrow-redo" size={11} color={colors.honey} style={styles.fwdImageLabelIcon} />
            <View style={styles.fwdImageLabelTextWrap}>
              <Text style={[styles.fwdImageLabelText, { color: colors.text }]} numberOfLines={1} ellipsizeMode="tail">
                От {forwardInfo.from}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => onImagePress && onImagePress(fwdUrl)}
            onLongPress={handleLongPress}
            activeOpacity={0.9}
            delayLongPress={250}
          >
            <Image
              source={{ uri: fwdUrl }}
              cachePolicy="disk"
              style={[styles.image, { borderRadius: 0 }]}
              contentFit="cover"
            />
            {!fwdCaption && (
              <View style={styles.imageTimeOverlay}>
                <Text style={styles.imageTimeText}>{timeStr}</Text>
              </View>
            )}
          </TouchableOpacity>
          {fwdCaption && (
            <View style={styles.imageCaption}>
              <MessageText
                text={fwdCaption}
                style={[styles.messageText, isOwn ? styles.ownText : { color: colors.text }]}
                linkColor="#1565C0"
              />
              <View style={styles.timeRow}>
                <Text style={[styles.timeText, isOwn ? styles.ownTime : { color: colors.textMuted }]}>
                  {timeStr}
                </Text>
                {isOwn && (
                  <Text style={[styles.statusText, isRead ? { color: '#4FC3F7' } : styles.ownTime]}>
                    {chatType === 'direct' ? (isRead ? ' ✓✓' : ' ✓') : ' ✓'}
                  </Text>
                )}
              </View>
            </View>
          )}
        </View>
      );
    }

    // Forwarded text
    if (forwardInfo && forwardInfo.originalType === 'text') {
      return (
        <>
          {renderForwardHeader(forwardInfo)}
          <MessageText
            text={forwardInfo.content}
            style={[styles.messageText, isOwn ? styles.ownText : { color: colors.text }]}
            linkColor="#1565C0"
          />
          <View style={styles.timeRow}>
            <Text style={[styles.timeText, isOwn ? styles.ownTime : { color: colors.textMuted }]}>
              {timeStr}
            </Text>
            {isOwn && (
              <Text style={[styles.statusText, isRead ? { color: '#4FC3F7' } : styles.ownTime]}>
                {chatType === 'direct' ? (isRead ? ' ✓✓' : ' ✓') : ' ✓'}
              </Text>
            )}
          </View>
        </>
      );
    }

    if (message.type === 'image') {
      const { url: imgUrl, caption } = parseImageContent(message.content);
      return (
        <View>
          <TouchableOpacity
            onPress={() => onImagePress && onImagePress(imgUrl)}
            onLongPress={handleLongPress}
            activeOpacity={0.9}
            delayLongPress={250}
          >
            <Image
              source={{ uri: imgUrl }}
              cachePolicy="disk"
              style={styles.image}
              contentFit="cover"
            />
            {/* Если подписи нет — таймстамп с белым фоном поверх фото */}
            {!caption && (
              <View style={styles.imageTimeOverlay}>
                <Text style={styles.imageTimeText}>{timeStr}</Text>
                {isOwn && (
                  <Text style={[styles.imageTimeText, isRead && { color: '#4FC3F7' }]}>
                    {chatType === 'direct' ? (isRead ? ' ✓✓' : ' ✓') : ' ✓'}
                  </Text>
                )}
              </View>
            )}
          </TouchableOpacity>
          {caption && (
            <View style={styles.imageCaption}>
              <MessageText
                text={caption}
                style={[styles.messageText, isOwn ? styles.ownText : { color: colors.text }]}
                linkColor="#1565C0"
              />
              <View style={styles.timeRow}>
                {wasEdited && (
                  <Text style={[styles.editedText, isOwn ? styles.ownTime : { color: colors.textMuted }]}>
                    изм.{' '}
                  </Text>
                )}
                <Text style={[styles.timeText, isOwn ? styles.ownTime : { color: colors.textMuted }]}>
                  {timeStr}
                </Text>
                {isOwn && (
                  <Text style={[styles.statusText, isRead ? { color: '#4FC3F7' } : styles.ownTime]}>
                    {chatType === 'direct' ? (isRead ? ' ✓✓' : ' ✓') : ' ✓'}
                  </Text>
                )}
              </View>
            </View>
          )}
        </View>
      );
    }

    return (
      <>
        {message.replyTo && (
          <View style={[styles.replyContainer, !isOwn && { borderLeftColor: colors.honey }]}>
            <View style={[styles.replyBar, { backgroundColor: isOwn ? 'rgba(255,255,255,0.5)' : colors.honey }]} />
            <View style={styles.replyContent}>
              <Text
                style={[styles.replyName, !isOwn && { color: colors.honey }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {message.replyTo.sender?.firstName} {message.replyTo.sender?.lastName}
              </Text>
              {message.replyTo.type === 'image' ? (
                <View style={styles.replyImageRow}>
                  <ImageMicroPreview
                    uri={parseImageContent(message.replyTo.content).url}
                    size={34}
                    borderRadius={6}
                  />
                  <Text
                    style={[styles.replyText, !isOwn && { color: colors.textMuted }, styles.replyImageCaption]}
                    numberOfLines={2}
                  >
                    {parseImageContent(message.replyTo.content).caption?.trim() || 'Фото'}
                  </Text>
                </View>
              ) : (
                <Text style={[styles.replyText, !isOwn && { color: colors.textMuted }]} numberOfLines={2}>
                  {message.replyTo.content}
                </Text>
              )}
            </View>
          </View>
        )}
        <MessageText
          text={message.content}
          style={[styles.messageText, isOwn ? styles.ownText : { color: colors.text }]}
          linkColor={isOwn ? '#1565C0' : '#1565C0'}
        />
        <View style={styles.timeRow}>
          {wasEdited && (
            <Text style={[styles.editedText, isOwn ? styles.ownTime : { color: colors.textMuted }]}>
              изм.{' '}
            </Text>
          )}
          <Text style={[styles.timeText, isOwn ? styles.ownTime : { color: colors.textMuted }]}>
            {timeStr}
          </Text>
          {isOwn && (
            <Text style={[
              styles.statusText,
              isRead ? { color: '#4FC3F7' } : styles.ownTime,
            ]}>
              {chatType === 'direct' ? (isRead ? ' ✓✓' : ' ✓') : ' ✓'}
            </Text>
          )}
        </View>
      </>
    );
  };

  const bubbleNode = (
    <TouchableOpacity
      onLongPress={handleLongPress}
      activeOpacity={0.8}
      style={[styles.row, isOwn ? styles.ownRow : styles.otherRow]}
    >
      {!isOwn && (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => message.senderId && onAvatarPress?.(message.senderId)}
          disabled={!onAvatarPress}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Avatar
            uri={message.sender?.avatarUrl}
            firstName={message.sender?.firstName}
            lastName={message.sender?.lastName}
            size={40}
          />
        </TouchableOpacity>
      )}
      <View style={[
        styles.bubbleWrapper,
        isOwn && styles.bubbleWrapperOwn,
        (message.type === 'image' || forwardInfo?.originalType === 'image') && styles.bubbleWrapperImage,
      ]}>
        <View
          style={[
            styles.bubble,
            isOwn ? ownBubbleStyle : otherBubbleStyle,
            // Telegram-like corners (keep colors unchanged)
            isOwn
              ? { borderBottomRightRadius: 6, borderBottomLeftRadius: 18 }
              : { borderBottomLeftRadius: 6, borderBottomRightRadius: 18 },
            message.type === 'image' && styles.imageBubble,
            forwardInfo?.originalType === 'image' && { padding: 0, overflow: 'hidden' as const },
            !isOwn && message.type !== 'image' && forwardInfo?.originalType !== 'image' && { borderWidth: 1, borderColor: colors.border },
            message.type === 'text' &&
              (message.replyTo || forwardInfo) && { minWidth: Math.min(SCREEN_WIDTH * 0.42, 200) },
          ]}
        >
          {!isOwn && (
            message.type === 'image' || forwardInfo?.originalType === 'image' ? (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => message.senderId && onAvatarPress?.(message.senderId)}
                disabled={!onAvatarPress}
                style={styles.senderNameMediaHeader}
              >
                <Text style={[styles.senderNameMediaHeaderText, { color: colors.text }]}>
                  {message.sender?.firstName} {message.sender?.lastName}
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => message.senderId && onAvatarPress?.(message.senderId)}
                disabled={!onAvatarPress}
              >
                <Text style={[styles.senderNameInBubble, { color: colors.text }]}>
                  {message.sender?.firstName} {message.sender?.lastName}
                </Text>
              </TouchableOpacity>
            )
          )}
          {bubbleContent()}
        </View>
        {reactions.length > 0 && (
          <View style={[styles.reactionsRow, isOwn && styles.reactionsRowOwn]}>
            {reactions.map((r) => (
              <TouchableOpacity
                key={r.emoji}
                style={[
                  styles.reaction,
                  { backgroundColor: colors.bgPanel, borderColor: colors.border },
                  r.hasMyReaction && { borderColor: colors.honey, backgroundColor: colors.honeyLight },
                ]}
                onPress={() => handleReact(r.emoji)}
                activeOpacity={0.7}
              >
                <Text style={styles.reactionText}>{r.emoji} {r.count}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  return (
    <>
      {isImageLike ? (
        // Для фото/стикеров не перехватываем горизонтальный жест —
        // иначе iOS свайп-назад становится "тяжёлым" прямо на картинке.
        bubbleNode
      ) : (
        <Swipeable
          ref={swipeableRef}
          renderLeftActions={!isOwn ? renderSwipeAction : undefined}
          renderRightActions={isOwn ? renderSwipeAction : undefined}
          onSwipeableOpen={handleSwipeOpen}
          friction={2}
          overshootLeft={false}
          overshootRight={false}
          leftThreshold={60}
          rightThreshold={60}
        >
          {bubbleNode}
        </Swipeable>
      )}

      {/* Action Menu Modal */}
      <Modal
        visible={menuVisible}
        transparent
        animationType="fade"
        onRequestClose={closeMenu}
      >
        <Pressable style={styles.overlay} onPress={closeMenu}>
          <Pressable style={[styles.menuContainer, { backgroundColor: colors.bg }]} onPress={(e) => e.stopPropagation()}>
            {/* Quick reactions row */}
            {onReact && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.reactionsBar}
              >
                {QUICK_REACTIONS.map((emoji) => (
                  <TouchableOpacity
                    key={emoji}
                    style={[styles.reactionBtn, { backgroundColor: colors.bgPanel }]}
                    onPress={() => handleReaction(emoji)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.reactionBtnText}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            {/* Action items */}
            <View style={styles.actionsList}>
              {actions.map((action, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={[
                    styles.actionItem,
                    idx < actions.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                  ]}
                  onPress={action.onPress}
                  activeOpacity={0.6}
                >
                  <Ionicons
                    name={action.icon}
                    size={22}
                    color={action.destructive ? colors.error : colors.text}
                    style={styles.actionIcon}
                  />
                  <Text style={[
                    styles.actionLabel,
                    { color: action.destructive ? colors.error : colors.text },
                  ]}>
                    {action.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginVertical: 2,
    paddingHorizontal: 8,
    gap: 8,
  },
  ownRow: {
    justifyContent: 'flex-end',
  },
  otherRow: {
    justifyContent: 'flex-start',
  },
  bubbleWrapper: {
    maxWidth: '78%',
  },
  bubbleWrapperOwn: {
    alignItems: 'flex-end',
  },
  bubbleWrapperImage: {
    maxWidth: '80%',
  },
  senderNameInBubble: {
    fontSize: 13.5,
    fontWeight: '700',
    marginBottom: 3,
  },
  bubble: {
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingTop: 7,
    paddingBottom: 6,
    position: 'relative',
    minWidth: 64,
    // Telegram-like: flatter bubble (no drop shadow)
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  senderNameMediaHeader: {
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 4,
  },
  senderNameMediaHeaderText: {
    fontSize: 13,
    fontWeight: '700',
  },
  imageBubble: {
    padding: 0,
    overflow: 'hidden',
  },
  imageCaption: {
    paddingHorizontal: 12,
    paddingTop: 7,
    paddingBottom: 6,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 21,
  },
  ownText: {
    color: '#1A1A1A',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 1,
    marginRight: -2,
  },
  timeText: {
    fontSize: 11,
  },
  ownTime: {
    color: 'rgba(0,0,0,0.45)',
  },
  editedText: {
    fontSize: 10,
    fontStyle: 'italic',
  },
  statusText: {
    fontSize: 11,
  },
  image: {
    width: SCREEN_WIDTH * 0.66,
    height: SCREEN_WIDTH * 0.66,
    borderRadius: 14,
  },
  fwdImageLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    gap: 4,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    minWidth: 0,
  },
  fwdImageLabelIcon: { flexShrink: 0 },
  fwdImageLabelTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  fwdImageLabelText: {
    fontSize: 12,
    fontWeight: '600',
  },
  imageTimeOverlay: {
    position: 'absolute',
    bottom: 6,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  imageTimeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '500',
  },
  systemContainer: {
    alignItems: 'center',
    marginVertical: 8,
    paddingHorizontal: 16,
  },
  systemText: {
    fontSize: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    textAlign: 'center',
    overflow: 'hidden',
  },
  forwardHeader: {
    borderLeftWidth: 3,
    paddingLeft: 8,
    marginBottom: 8,
    minWidth: 0,
  },
  forwardTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  forwardFrom: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 1,
    minWidth: 0,
  },
  replyContainer: {
    flexDirection: 'row',
    marginBottom: 6,
    opacity: 0.85,
  },
  replyBar: {
    width: 3,
    borderRadius: 2,
    marginRight: 6,
  },
  replyContent: {
    flex: 1,
    minWidth: 0,
  },
  replyName: {
    fontSize: 13,
    fontWeight: '700',
    color: 'rgba(0,0,0,0.7)',
    marginBottom: 2,
  },
  replyText: {
    fontSize: 14,
    color: 'rgba(0,0,0,0.5)',
  },
  replyImageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
    marginTop: 1,
  },
  replyImageCaption: {
    flex: 1,
    minWidth: 0,
  },
  swipeAction: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 60,
    paddingHorizontal: 8,
  },
  swipeActionLeft: {
    alignItems: 'flex-start',
  },
  swipeActionRight: {
    alignItems: 'flex-end',
  },
  reactionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 3,
    marginLeft: 10,
  },
  reactionsRowOwn: {
    justifyContent: 'flex-end',
    marginLeft: 0,
    marginRight: 10,
  },
  reaction: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
  },
  reactionText: {
    fontSize: 15,
  },
  // Menu modal styles
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuContainer: {
    width: SCREEN_WIDTH * 0.8,
    maxWidth: 320,
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
  },
  reactionsBar: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 8,
  },
  reactionBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactionBtnText: {
    fontSize: 24,
  },
  actionsList: {
    paddingBottom: 4,
  },
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 18,
  },
  actionIcon: {
    marginRight: 14,
    width: 24,
  },
  actionLabel: {
    fontSize: 16,
  },
});

export default React.memo(MessageBubble);
