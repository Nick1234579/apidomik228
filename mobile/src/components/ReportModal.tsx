import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/useTheme';
import { reportUser } from '../api/users';

const REASONS = [
  'Спам',
  'Оскорбления',
  'Неприемлемый контент',
  'Мошенничество',
  'Другое',
];

interface ReportModalProps {
  visible: boolean;
  onClose: () => void;
  reportedUserId: string;
  reportedUserName: string;
  messageId?: string;
}

const ReportModal: React.FC<ReportModalProps> = ({
  visible,
  onClose,
  reportedUserId,
  reportedUserName,
  messageId,
}) => {
  const { colors } = useTheme();
  const [selectedReason, setSelectedReason] = useState<string | null>(null);
  const [customReason, setCustomReason] = useState('');
  const [sending, setSending] = useState(false);

  const reason = selectedReason === 'Другое' ? customReason.trim() : selectedReason;
  const canSend = !!reason && reason.length > 0;

  const handleSend = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      await reportUser(reportedUserId, reason!, messageId);
      Alert.alert('Жалоба отправлена', 'Модераторы рассмотрят вашу жалобу.');
      handleClose();
    } catch {
      Alert.alert('Ошибка', 'Не удалось отправить жалобу. Попробуйте позже.');
    } finally {
      setSending(false);
    }
  };

  const handleClose = () => {
    setSelectedReason(null);
    setCustomReason('');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <SafeAreaView style={[styles.sheet, { backgroundColor: colors.bg }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <TouchableOpacity onPress={handleClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.title, { color: colors.text }]}>Пожаловаться</Text>
            <View style={{ width: 24 }} />
          </View>

          <View style={styles.body}>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              На пользователя {reportedUserName}
            </Text>

            {/* Reason chips */}
            <View style={styles.reasons}>
              {REASONS.map((r) => {
                const active = selectedReason === r;
                return (
                  <TouchableOpacity
                    key={r}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.honey : colors.bgInput,
                        borderColor: active ? colors.honeyDark : colors.border,
                      },
                    ]}
                    onPress={() => setSelectedReason(r)}
                  >
                    <Text style={[styles.chipText, { color: active ? '#1A1A1A' : colors.text }]}>
                      {r}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Custom reason input */}
            {selectedReason === 'Другое' && (
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.bgInput,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                placeholder="Опишите причину..."
                placeholderTextColor={colors.textMuted}
                value={customReason}
                onChangeText={setCustomReason}
                multiline
                maxLength={500}
              />
            )}

            {/* Send button */}
            <TouchableOpacity
              style={[
                styles.sendBtn,
                { backgroundColor: canSend ? colors.error : colors.border },
              ]}
              onPress={handleSend}
              disabled={!canSend || sending}
            >
              {sending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.sendBtnText}>Отправить жалобу</Text>
              )}
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  body: {
    padding: 16,
  },
  subtitle: {
    fontSize: 14,
    marginBottom: 16,
  },
  reasons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '500',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    fontSize: 15,
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: 16,
  },
  sendBtn: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  sendBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});

export default ReportModal;
