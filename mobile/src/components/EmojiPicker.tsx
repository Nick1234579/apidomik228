import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Modal,
  SafeAreaView,
} from 'react-native';
import { useTheme } from '../theme/useTheme';

const EMOJIS: string[] = [
  '😀','😁','😂','🤣','😃','😄','😅','😆',
  '😉','😊','😋','😎','😍','🥰','😘','😗',
  '🤔','🤗','🤩','🥳','😏','😒','😞','😔',
  '😢','😭','😤','😡','🤯','😱','😳','🥺',
  '👍','👎','👌','✌️','🤞','👋','🙏','👏',
  '💪','🤝','❤️','🧡','💛','💚','💙','💜',
  '🩷','🖤','🤍','💔','❣️','💕','💖','💗',
  '🔥','✨','⭐','🌟','💫','🌈','☀️','🌤️',
  '⛅','🌧️','❄️','☃️','🌊','🌸','🌺','🌻',
  '🌹','🌷','🌼','🍀','🌿','🌱','🌴','🌳',
  '🐝','🦋','🐞','🐣','🐱','🐶','🦊','🐻',
  '🍎','🍊','🍋','🍓','🍒','🍑','🍯','🍵',
  '🎉','🎊','🎁','🎈','🎯','🎨','🎶','🎵',
  '🏡','🏠','🏖️','🏝️','⏰','🔔','📌','🔑',
  '✅','❌','❗','❓','💯','🆗','🆕','📊',
];


interface EmojiPickerProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (emoji: string) => void;
}

const EmojiPicker: React.FC<EmojiPickerProps> = ({ visible, onClose, onSelect }) => {
  const { colors } = useTheme();
  const renderEmoji = ({ item }: { item: string }) => (
    <TouchableOpacity
      style={styles.cell}
      onPress={() => {
        onSelect(item);
        onClose();
      }}
      activeOpacity={0.6}
    >
      <Text style={styles.emoji}>{item}</Text>
    </TouchableOpacity>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} onPress={onClose} activeOpacity={1} />
        <View style={[styles.panel, { backgroundColor: colors.bgPanel, borderTopColor: colors.border }]}>
          <View style={styles.header}>
            <Text style={[styles.headerText, { color: colors.text }]}>😊 Эмодзи</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={[styles.closeBtnText, { color: colors.textMuted }]}>✕</Text>
            </TouchableOpacity>
          </View>
          <FlatList
            data={EMOJIS}
            keyExtractor={(_, i) => String(i)}
            renderItem={renderEmoji}
            numColumns={7}
            contentContainerStyle={styles.grid}
            showsVerticalScrollIndicator={false}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    flex: 1,
  },
  panel: {
    maxHeight: 380,
    borderTopWidth: 1,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  headerText: {
    fontSize: 17,
    fontWeight: '600',
  },
  closeBtn: {
    padding: 8,
  },
  closeBtnText: {
    fontSize: 22,
  },
  grid: {
    paddingHorizontal: 6,
  },
  cell: {
    flex: 1,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '14.28%',
  },
  emoji: {
    fontSize: 32,
  },
});

export default React.memo(EmojiPicker);
