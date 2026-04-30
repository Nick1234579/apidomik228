import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { useAuthStore } from '../stores/authStore';
import { API_BASE_URL } from '../config';

const POLL_INTERVAL = 10000;

const NetworkStatus: React.FC = () => {
  const { colors } = useTheme();
  const [isOffline, setIsOffline] = useState(false);
  const [wasOffline, setWasOffline] = useState(false);
  const slideAnim = useRef(new Animated.Value(-40)).current;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const initialize = useAuthStore((s) => s.initialize);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  useEffect(() => {
    const checkConnection = async () => {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        await fetch(`${API_BASE_URL}/api/health`, { method: 'HEAD', signal: controller.signal });
        clearTimeout(timeout);
        if (isOffline) {
          setWasOffline(true);
          setTimeout(() => setWasOffline(false), 3000);
          // Переподключение — проверяем токен
          if (isAuthenticated) {
            initialize();
          }
        }
        setIsOffline(false);
      } catch {
        setIsOffline(true);
      }
    };

    checkConnection();
    timerRef.current = setInterval(checkConnection, POLL_INTERVAL);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isOffline, isAuthenticated, initialize]);

  useEffect(() => {
    const show = isOffline || wasOffline;
    Animated.timing(slideAnim, {
      toValue: show ? 0 : -40,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [isOffline, wasOffline, slideAnim]);

  if (!isOffline && !wasOffline) return null;

  return (
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor: isOffline ? colors.error : colors.success,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <Text style={styles.text}>
        {isOffline ? '⚡ Нет подключения к серверу' : '✓ Подключение восстановлено'}
      </Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1000,
    paddingVertical: 8,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  text: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
});

export default NetworkStatus;
