import React from 'react';
import { Text, Linking, type TextStyle } from 'react-native';

const URL_REGEX = /(https?:\/\/[^\s<>"]+)/g;

interface MessageTextProps {
  text: string;
  style?: TextStyle;
  linkColor?: string;
}

const MessageText: React.FC<MessageTextProps> = ({ text, style, linkColor = '#F5A623' }) => {
  const parts = text.split(URL_REGEX);

  return (
    <Text style={style}>
      {parts.map((part, i) => {
        if (URL_REGEX.test(part)) {
          URL_REGEX.lastIndex = 0;
          return (
            <Text
              key={i}
              style={{ color: linkColor, textDecorationLine: 'underline' }}
              onPress={() => Linking.openURL(part).catch(() => {})}
            >
              {part}
            </Text>
          );
        }
        return <Text key={i}>{part}</Text>;
      })}
    </Text>
  );
};

export default React.memo(MessageText);
