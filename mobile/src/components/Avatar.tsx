import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { useTheme } from '../theme/useTheme';

interface AvatarProps {
  uri?: string | null;
  firstName?: string;
  lastName?: string;
  size?: number;
}

function getInitials(firstName?: string, lastName?: string): string {
  const f = (firstName ?? '').trim()[0] ?? '';
  const l = (lastName ?? '').trim()[0] ?? '';
  return (f + l).toUpperCase() || '?';
}

function stringToColor(str: string): string {
  const palette = [
    '#F5A623', '#E8951F', '#6B8E23', '#4682B4',
    '#8B4513', '#556B2F', '#8B008B', '#2F4F4F',
    '#B8860B', '#483D8B',
  ];
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return palette[Math.abs(hash) % palette.length]!;
}

const Avatar: React.FC<AvatarProps> = ({ uri, firstName, lastName, size = 40 }) => {
  const { colors } = useTheme();
  const initials = getInitials(firstName, lastName);
  const bgColor = stringToColor((firstName ?? '') + (lastName ?? ''));
  const fontSize = size * 0.38;

  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={[styles.image, { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.border }]}
      />
    );
  }

  return (
    <View
      style={[
        styles.placeholder,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bgColor },
      ]}
    >
      <Text style={[styles.initials, { fontSize, color: colors.white }]}>{initials}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  image: {},
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});

export default Avatar;
