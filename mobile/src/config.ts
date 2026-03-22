// ====================================================
// КОНФИГУРАЦИЯ АПИ-ДОМИК
// ====================================================
//
// ШАГ 1: Найдите IP-адрес вашего компьютера:
//   Windows:  откройте CMD → введите "ipconfig"
//             ищите "IPv4 Address" — обычно 192.168.x.x
//   Mac/Linux: откройте Terminal → введите "ifconfig"
//             ищите "inet" под интерфейсом en0/wlan0
//
// ШАГ 2: Замените значение LOCAL_IP ниже на ваш IP:
//   const LOCAL_IP = '192.168.1.42';  // ← ваш реальный IP
//
// ШАГ 3: Убедитесь, что телефон и компьютер в одной Wi-Fi сети!
//   Если они в разных сетях — используйте --tunnel:
//   npx expo start --tunnel
//
// ВАЖНО: localhost и 127.0.0.1 НЕ работают на телефоне!
//         Телефон не видит localhost вашего компьютера.
//
// Для продакшн-сервера (VDS/VPS):
//   Установите USE_PRODUCTION = true
//   Укажите ваш домен или IP сервера в PRODUCTION_URL
// ====================================================

// ← ИЗМЕНИТЕ ЭТО НА IP ВАШЕГО КОМПЬЮТЕРА (см. инструкцию выше)
const LOCAL_IP = '192.168.0.12'; // Пример: '192.168.1.100'
const LOCAL_PORT = 3000;

// Установите true для использования продакшн сервера (VDS/VPS)
const USE_PRODUCTION = false;

// ← Замените на ваш реальный домен/IP продакшн-сервера
const PRODUCTION_URL = 'https://api.yourdomain.ru';

export const API_BASE_URL = USE_PRODUCTION
  ? PRODUCTION_URL
  : `http://${LOCAL_IP}:${LOCAL_PORT}`;

export const WS_BASE_URL = USE_PRODUCTION
  ? PRODUCTION_URL.replace('https://', 'wss://').replace('http://', 'ws://')
  : `ws://${LOCAL_IP}:${LOCAL_PORT}`;

export const GROUP_CHAT_ID = '00000000-0000-0000-0000-000000000001';

// Цвета оставлены для обратной совместимости.
// Используйте useTheme() из src/theme/useTheme.ts для поддержки тёмной темы.
export const COLORS = {
  primary: '#F5A623',
  primaryDark: '#E8951F',
  primaryLight: '#FFF3DC',
  white: '#FFFFFF',
  background: '#FFF9F0',
  surface: '#FFFFFF',
  border: '#E8E0D5',
  text: '#1A1A1A',
  textSecondary: '#7A7A7A',
  textLight: '#AAAAAA',
  error: '#E53E3E',
  success: '#38A169',
  ownMessage: '#F5A623',
  otherMessage: '#FFFFFF',
  inputBackground: '#F5F5F5',
};
