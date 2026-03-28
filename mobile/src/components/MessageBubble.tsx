import React, { useRef } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Animated,
} from 'react-native';
import Swipeable from 'react-native-gesture-handler/Swipeable';
import * as Clipboard from 'expo-clipboard';
import dayjs from 'dayjs';
import 'dayjs/locale/ru';
import Avatar from './Avatar';
import MessageText from './MessageText';
import { useTheme } from '../theme/useTheme';
import type { Message } from '../api/messages';
import type { User } from '../api/auth';

dayjs.locale('ru');

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '🔥', '🐝', '👏', '🙏'];

interface Reaction {
  emoji: string;
  count: number;
  hasMyReaction: boolean;
}

interface MessageBubbleProps {
  message: Message;
  currentUser: User;
  readReceipts?: Record<string, string>; // userId → lastReadAt
  chatType?: 'direct' | 'group';
  onReply?: (message: Message) => void;
  onDelete?: (messageId: string) => void;
  onEdit?: (message: Message) => void;
  onImagePress?: (url: string) => void;
  onReact?: (messageId: string, emoji: string) => void;
  onForward?: (message: Message) => void;
  onPin?: (messageId: string) => void;
  onReport?: (message: Message) => void;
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
}) => {
  const { colors } = useTheme();
  const isOwn = message.senderId === currentUser.id;

  // Определяем статус прочтения для своих сообщений в ЛС
  const isRead = (() => {
    if (!isOwn || chatType !== 'direct' || !readReceipts) return false;
    // Ищем lastReadAt собеседника (не свой)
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

  // Swipe action — arrow indicator
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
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
    // Try haptic if available
    try {
      const Haptics = require('expo-haptics');
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } catch { /* no haptics */ }

    const actions: Array<{ text: string; style?: 'cancel' | 'destructive'; onPress: () => void }> = [];

    if (isOwn && onEdit && message.type === 'text') {
      actions.push({
        text: 'Редактировать',
        onPress: () => onEdit(message),
      });
    }

    if (onReply) {
      actions.push({
        text: 'Ответить',
        onPress: () => onReply(message),
      });
    }

    // Reactions
    if (onReact) {
      actions.push({
        text: 'Реакция 😊',
        onPress: () => {
          Alert.alert(
            'Реакция',
            'Выберите реакцию',
            [
              ...QUICK_REACTIONS.map((emoji) => ({
                text: emoji,
                onPress: () => onReact(message.id, emoji),
              })),
              { text: 'Отмена', style: 'cancel' as const, onPress: () => {} },
            ]
          );
        },
      });
    }

    // Forward
    if (onForward && message.type === 'text') {
      actions.push({
        text: 'Переслать',
        onPress: () => onForward(message),
      });
    }

    if (onPin) {
      const isMod = currentUser.role === 'owner' || currentUser.role === 'moderator';
      if (isMod) {
        actions.push({
          text: message.pinned ? '📌 Открепить' : '📌 Закрепить',
          onPress: () => onPin(message.id),
        });
      }
    }

    if (message.type === 'text') {
      actions.push({
        text: 'Копировать',
        onPress: () => {
          Clipboard.setStringAsync(message.content).catch(() => {});
        },
      });
    }

    if (!isOwn && onReport) {
      actions.push({
        text: '🚩 Пожаловаться',
        onPress: () => onReport(message),
      });
    }

    if (isOwn && onDelete) {
      actions.push({
        text: 'Удалить',
        style: 'destructive',
        onPress: () => {
          Alert.alert('Удалить сообщение', 'Вы уверены?', [
            { text: 'Отмена', style: 'cancel' },
            { text: 'Удалить', style: 'destructive', onPress: () => onDelete(message.id) },
          ]);
        },
      });
    }

    actions.push({ text: 'Закрыть', style: 'cancel', onPress: () => {} });

    Alert.alert(
      'Действие',
      undefined,
      actions.map((a) => ({ text: a.text, style: a.style, onPress: a.onPress }))
    );
  };

  const timeStr = dayjs(message.createdAt).format('HH:mm');
  const wasEdited = !!message.isEdited;

  const ownBubbleStyle = { backgroundColor: colors.ownMessage };
  const otherBubbleStyle = { backgroundColor: colors.otherMessage };

  // Reactions from message (backend may return them)
  const reactions: Reaction[] = (message as any).reactions ?? [];

  const handleReact = (emoji: string) => {
    onReact?.(message.id, emoji);
  };

  const bubbleContent = () => {
    if (message.type === 'image') {
      return (
        <TouchableOpacity
          onPress={() => onImagePress && onImagePress(message.content)}
          activeOpacity={0.9}
        >
          <Image
            source={{ uri: message.content }}
            style={styles.image}
            resizeMode="cover"
          />
          <Text style={[styles.timeText, isOwn ? styles.ownTime : { color: colors.textMuted }]}>
            {timeStr}
          </Text>
        </TouchableOpacity>
      );
    }

    return (
      <>
        {message.replyTo && (
          <View style={[styles.replyContainer, !isOwn && { borderLeftColor: colors.honey }]}>
            <View style={[styles.replyBar, { backgroundColor: isOwn ? 'rgba(255,255,255,0.5)' : colors.honey }]} />
            <View style={styles.replyContent}>
              <Text style={[styles.replyName, !isOwn && { color: colors.honey }]}>
                {message.replyTo.sender?.firstName} {message.replyTo.sender?.lastName}
              </Text>
              <Text style={[styles.replyText, !isOwn && { color: colors.textMuted }]} numberOfLines={1}>
                {message.replyTo.type === 'image' ? '🖼 Изображение' : message.replyTo.content}
              </Text>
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
        <Avatar
          uri={message.sender?.avatarUrl}
          firstName={message.sender?.firstName}
          lastName={message.sender?.lastName}
          size={36}
        />
      )}
      <View style={[styles.bubbleWrapper, isOwn && styles.bubbleWrapperOwn]}>
        {!isOwn && (
          <Text style={[styles.senderName, { color: colors.honey }]}>
            {message.sender?.firstName} {message.sender?.lastName}
          </Text>
        )}
        <View
          style={[
            styles.bubble,
            isOwn ? ownBubbleStyle : otherBubbleStyle,
            message.type === 'image' && styles.imageBubble,
            !isOwn && { borderWidth: 1, borderColor: colors.border },
          ]}
        >
          {bubbleContent()}
        </View>
        {/* Reactions */}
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
      {isOwn && (
        <Avatar
          uri={currentUser.avatarUrl}
          firstName={currentUser.firstName}
          lastName={currentUser.lastName}
          size={36}
        />
      )}
    </TouchableOpacity>
  );

  return (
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
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginVertical: 2,
    paddingHorizontal: 8,
    gap: 6,
  },
  ownRow: {
    justifyContent: 'flex-end',
  },
  otherRow: {
    justifyContent: 'flex-start',
  },
  bubbleWrapper: {
    maxWidth: '72%',
  },
  bubbleWrapperOwn: {
    alignItems: 'flex-end',
  },
  senderName: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 2,
    marginLeft: 10,
  },
  bubble: {
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    paddingBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
  },
  imageBubble: {
    padding: 0,
    overflow: 'hidden',
  },
  messageText: {
    fontSize: 16,
    lineHeight: 22,
  },
  ownText: {
    color: '#1A1A1A',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 2,
  },
  timeText: {
    fontSize: 12,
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
    width: 220,
    height: 180,
    borderRadius: 18,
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
});

export default React.memo(MessageBubble);
