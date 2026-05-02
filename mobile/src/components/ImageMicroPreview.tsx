import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Image } from 'expo-image';

type Props = {
  uri: string;
  size?: number;
  borderRadius?: number;
};

/** Квадратное превью по URL (закреп, ответ, инпут) */
const ImageMicroPreview: React.FC<Props> = ({ uri, size = 36, borderRadius = 6 }) => {
  const u = uri?.trim();
  if (!u) return null;
  return (
    <View style={[styles.wrap, { width: size, height: size, borderRadius }]}>
      <Image
        source={{ uri: u }}
        style={StyleSheet.absoluteFillObject}
        contentFit="cover"
        cachePolicy="disk"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: '#00000014',
  },
});

export default React.memo(ImageMicroPreview);
