import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet } from 'react-native';
import { useTheme } from '../theme/useTheme';

interface SkeletonProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: object;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  width = '100%',
  height = 16,
  borderRadius = 8,
  style,
}) => {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.3,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        {
          width: width as number,
          height,
          borderRadius,
          backgroundColor: colors.border,
          opacity,
        },
        style,
      ]}
    />
  );
};

export const MessageSkeleton: React.FC<{ isOwn?: boolean }> = ({ isOwn = false }) => {
  const { colors } = useTheme();
  return (
    <View
      style={[
        skeletonStyles.messageRow,
        isOwn ? skeletonStyles.ownRow : skeletonStyles.otherRow,
      ]}
    >
      {!isOwn && <Skeleton width={32} height={32} borderRadius={16} />}
      <View style={[skeletonStyles.bubble, { backgroundColor: colors.bgPanel }]}>
        <Skeleton width={isOwn ? 160 : 120} height={14} />
        <Skeleton width={60} height={10} style={{ marginTop: 6 }} />
      </View>
      {isOwn && <Skeleton width={32} height={32} borderRadius={16} />}
    </View>
  );
};

export const ChatItemSkeleton: React.FC = () => {
  const { colors } = useTheme();
  return (
    <View style={[skeletonStyles.chatItem, { backgroundColor: colors.bg, borderBottomColor: colors.border }]}>
      <Skeleton width={52} height={52} borderRadius={26} />
      <View style={skeletonStyles.chatInfo}>
        <View style={skeletonStyles.chatHeader}>
          <Skeleton width={140} height={14} />
          <Skeleton width={40} height={10} />
        </View>
        <Skeleton width={200} height={12} style={{ marginTop: 6 }} />
      </View>
    </View>
  );
};

const skeletonStyles = StyleSheet.create({
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginVertical: 4,
    paddingHorizontal: 8,
    gap: 6,
  },
  ownRow: {
    justifyContent: 'flex-end',
  },
  otherRow: {
    justifyContent: 'flex-start',
  },
  bubble: {
    borderRadius: 16,
    padding: 12,
    maxWidth: '70%',
    minWidth: 120,
  },
  chatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  chatInfo: {
    flex: 1,
  },
  chatHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
});
