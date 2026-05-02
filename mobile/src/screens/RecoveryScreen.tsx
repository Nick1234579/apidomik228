import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { apiClient, getErrorMessage } from '../api/client';
import { useTheme } from '../theme/useTheme';
import type { AuthStackParamList } from '../navigation/AuthNavigator';

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, 'Recovery'>;
};

const ACCENT = '#F28C00';

const RecoveryScreen: React.FC<Props> = ({ navigation }) => {
  const { colors } = useTheme();
  const [recoveryKey, setRecoveryKey] = useState('');
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const handleSubmit = async () => {
    if (!recoveryKey.trim() || !email.trim() || !newPassword.trim()) {
      Alert.alert('Ошибка', 'Заполните все поля');
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const res = await apiClient.post<{ message?: string }>('/api/auth/recovery', {
        recoveryKey: recoveryKey.trim(),
        email: email.trim().toLowerCase(),
        newPassword: newPassword.trim(),
      });
      setResult({ ok: true, message: (res.data as any).message ?? 'Пароль успешно сброшен!' });
    } catch (err) {
      setResult({ ok: false, message: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        bounces={false}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.logoContainer}>
          <Text style={styles.logoEmoji}>🔑</Text>
          <Text style={[styles.logoTitle, { color: colors.honey }]}>Восстановление доступа</Text>
          <Text style={[styles.logoSubtitle, { color: colors.textMuted }]}>Сброс пароля</Text>
        </View>

        <View style={[styles.form, { backgroundColor: colors.bgPanel, shadowColor: colors.text }]}>
          <Text style={[styles.label, { color: colors.text }]}>Ключ восстановления</Text>
          <TextInput
            style={[styles.input, { backgroundColor: colors.bgInput, color: colors.text, borderColor: colors.border }]}
            placeholder="Секретный ключ"
            placeholderTextColor={colors.textMuted}
            value={recoveryKey}
            onChangeText={setRecoveryKey}
            secureTextEntry
            editable={!loading}
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={[styles.label, { color: colors.text }]}>Email аккаунта</Text>
          <TextInput
            style={[styles.input, { backgroundColor: colors.bgInput, color: colors.text, borderColor: colors.border }]}
            placeholder="your@email.com"
            placeholderTextColor={colors.textMuted}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!loading}
          />

          <Text style={[styles.label, { color: colors.text }]}>Новый пароль</Text>
          <TextInput
            style={[styles.input, { backgroundColor: colors.bgInput, color: colors.text, borderColor: colors.border }]}
            placeholder="Минимум 6 символов"
            placeholderTextColor={colors.textMuted}
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            editable={!loading}
            onSubmitEditing={handleSubmit}
            returnKeyType="go"
          />

          {result && (
            <View
              style={[
                styles.resultBox,
                { backgroundColor: result.ok ? '#e8f5e9' : '#ffebee' },
              ]}
            >
              <Text style={{ color: result.ok ? '#2e7d32' : '#c62828', fontSize: 14 }}>
                {result.message}
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.button, { backgroundColor: ACCENT }, loading && { backgroundColor: '#F5B266' }]}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Сбросить пароль</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.link}
            onPress={() => navigation.goBack()}
            disabled={loading}
          >
            <Text style={[styles.linkText, { color: ACCENT }]}>
              ← Вернуться ко входу
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  logoContainer: { alignItems: 'center', marginBottom: 36 },
  logoEmoji: { fontSize: 56, marginBottom: 8 },
  logoTitle: { fontSize: 22, fontWeight: '800' },
  logoSubtitle: { fontSize: 14, marginTop: 4 },
  form: {
    borderRadius: 20,
    padding: 24,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6, marginTop: 12 },
  input: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    borderWidth: 1,
  },
  resultBox: {
    padding: 12,
    borderRadius: 10,
    marginTop: 16,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 24,
  },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  link: { alignItems: 'center', marginTop: 16, paddingVertical: 4 },
  linkText: { fontSize: 14, fontWeight: '600' },
});

export default RecoveryScreen;
