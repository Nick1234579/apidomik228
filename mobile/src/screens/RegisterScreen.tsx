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
  Image,
} from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuthStore } from '../stores/authStore';
import { getErrorMessage } from '../api/client';
import type { AuthStackParamList } from '../navigation/AuthNavigator';

const NAVY = '#1a237e';
const CREAM_BG = '#fffcef';
const INPUT_BG = '#fff6c8';
const NAVY_LIGHT = 'rgba(26, 35, 126, 0.45)';

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, 'Register'>;
};

const RegisterScreen: React.FC<Props> = ({ navigation }) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const register = useAuthStore((s) => s.register);

  const handleRegister = async () => {
    const trimFirstName = firstName.trim();
    const trimLastName = lastName.trim();
    const trimEmail = email.trim().toLowerCase();
    const trimPass = password.trim();
    const trimConfirm = confirmPassword.trim();

    if (!trimFirstName || !trimLastName || !trimEmail || !trimPass) {
      Alert.alert('Ошибка', 'Заполните все поля');
      return;
    }

    if (trimPass.length < 6) {
      Alert.alert('Ошибка', 'Пароль должен содержать не менее 6 символов');
      return;
    }

    if (trimPass !== trimConfirm) {
      Alert.alert('Ошибка', 'Пароли не совпадают');
      return;
    }

    setLoading(true);
    try {
      await register(trimEmail, trimPass, trimFirstName, trimLastName);
    } catch (err) {
      Alert.alert('Ошибка регистрации', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        bounces={false}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          {/* Logo header */}
          <View style={styles.logoSection}>
            <View style={styles.heroFrame}>
              <Image
                source={require('../../assets/login-hero.png')}
                style={styles.heroImg}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.logoTitle}>Мессенджер Сообщества</Text>
          </View>

          {/* Form */}
          <View style={styles.form}>
            <Text style={styles.formTitle}>Создать аккаунт</Text>

            <View style={styles.row}>
              <View style={styles.halfField}>
                <Text style={styles.label}>Имя</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Иван"
                  placeholderTextColor={NAVY_LIGHT}
                  value={firstName}
                  onChangeText={setFirstName}
                  autoCapitalize="words"
                  editable={!loading}
                />
              </View>
              <View style={styles.halfField}>
                <Text style={styles.label}>Фамилия</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Пчелов"
                  placeholderTextColor={NAVY_LIGHT}
                  value={lastName}
                  onChangeText={setLastName}
                  autoCapitalize="words"
                  editable={!loading}
                />
              </View>
            </View>

            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              placeholder="bee@example.com"
              placeholderTextColor={NAVY_LIGHT}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!loading}
            />

            <Text style={styles.label}>Пароль</Text>
            <TextInput
              style={styles.input}
              placeholder="Минимум 8 символов"
              placeholderTextColor={NAVY_LIGHT}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              editable={!loading}
            />

            <Text style={styles.label}>Подтвердите пароль</Text>
            <TextInput
              style={styles.input}
              placeholder="Повторите пароль"
              placeholderTextColor={NAVY_LIGHT}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              editable={!loading}
              onSubmitEditing={handleRegister}
              returnKeyType="go"
            />

            <TouchableOpacity
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={handleRegister}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>Зарегистрироваться</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.link}
              onPress={() => navigation.navigate('Login')}
              disabled={loading}
            >
              <Text style={styles.linkText}>
                Уже есть аккаунт?{' '}
                <Text style={styles.linkBold}>Войти</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: CREAM_BG,
  },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 40,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 8,
  },
  logoSection: {
    alignItems: 'center',
    paddingTop: 28,
    paddingBottom: 20,
    paddingHorizontal: 32,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(26, 35, 126, 0.18)',
  },
  heroFrame: {
    width: 180,
    height: 180,
    borderRadius: 90,
    overflow: 'hidden',
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 4,
    backgroundColor: '#fff',
  },
  heroImg: {
    width: '100%',
    height: '100%',
  },
  logoTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: NAVY,
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  form: {
    padding: 28,
    paddingTop: 24,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: NAVY,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  halfField: {
    flex: 1,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: NAVY,
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    backgroundColor: INPUT_BG,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    borderWidth: 1,
    borderColor: NAVY,
    color: NAVY,
  },
  button: {
    backgroundColor: NAVY,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 24,
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 6,
  },
  buttonDisabled: {
    backgroundColor: '#9fa8da',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  link: {
    alignItems: 'center',
    marginTop: 16,
    paddingVertical: 4,
  },
  linkText: {
    fontSize: 14,
    color: NAVY,
  },
  linkBold: {
    fontWeight: '700',
    color: NAVY,
  },
});

export default RegisterScreen;
