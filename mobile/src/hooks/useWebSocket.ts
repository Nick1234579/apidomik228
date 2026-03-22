import { useEffect, useRef, useCallback } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { useAuthStore } from '../stores/authStore';
import { WS_BASE_URL } from '../config';
import type { Message } from '../api/messages';

export interface WsEvent {
  type: string;
  payload?: unknown;
}

export interface MessageNewEvent {
  type: 'message:new';
  payload: Message;
}

export interface TypingEvent {
  type: 'typing:start' | 'typing:stop';
  payload: { userId: string; chatId: string };
}

export interface UserOnlineEvent {
  type: 'user:online' | 'user:offline';
  payload: { userId: string };
}

type WsIncomingEvent = MessageNewEvent | TypingEvent | UserOnlineEvent | WsEvent;

type EventHandler = (event: WsIncomingEvent) => void;

const RECONNECT_DELAY_MS = 3000;
const MAX_RECONNECT_ATTEMPTS = 10;
const PING_INTERVAL_MS = 30000;

let wsInstance: WebSocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let reconnectAttempts = 0;
const listeners = new Set<EventHandler>();

function clearTimers() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (pingTimer) {
    clearInterval(pingTimer);
    pingTimer = null;
  }
}

function connect(token: string) {
  if (wsInstance && (wsInstance.readyState === WebSocket.OPEN || wsInstance.readyState === WebSocket.CONNECTING)) {
    return;
  }

  const url = `${WS_BASE_URL}/ws?token=${encodeURIComponent(token)}`;
  wsInstance = new WebSocket(url);

  wsInstance.onopen = () => {
    reconnectAttempts = 0;
    // Запускаем пинг
    pingTimer = setInterval(() => {
      if (wsInstance?.readyState === WebSocket.OPEN) {
        wsInstance.send(JSON.stringify({ type: 'ping' }));
      }
    }, PING_INTERVAL_MS);
  };

  wsInstance.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data as string) as WsIncomingEvent;
      if (data.type === 'pong') return; // Игнорируем понги
      listeners.forEach((handler) => {
        try {
          handler(data);
        } catch {
          // Игнорируем ошибки в обработчиках
        }
      });
    } catch {
      // Игнорируем ошибки парсинга
    }
  };

  wsInstance.onerror = () => {
    // Ошибка обрабатывается в onclose
  };

  wsInstance.onclose = () => {
    clearTimers();
    if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
      reconnectAttempts++;
      const delay = RECONNECT_DELAY_MS * Math.min(reconnectAttempts, 4);
      reconnectTimer = setTimeout(() => {
        const currentToken = useAuthStore.getState().token;
        if (currentToken) {
          connect(currentToken);
        }
      }, delay);
    }
  };
}

function disconnect() {
  clearTimers();
  if (wsInstance) {
    wsInstance.onclose = null; // Предотвращаем переподключение
    wsInstance.close();
    wsInstance = null;
  }
  reconnectAttempts = 0;
}

export function useWebSocket(onEvent: EventHandler) {
  const token = useAuthStore((s) => s.token);
  const handlerRef = useRef<EventHandler>(onEvent);
  handlerRef.current = onEvent;

  const stableHandler = useCallback<EventHandler>((event) => {
    handlerRef.current(event);
  }, []);

  useEffect(() => {
    listeners.add(stableHandler);
    return () => {
      listeners.delete(stableHandler);
    };
  }, [stableHandler]);

  useEffect(() => {
    if (!token) {
      disconnect();
      return;
    }

    connect(token);

    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active' && token) {
        connect(token);
      } else if (nextState === 'background') {
        // При уходе в фон не отключаемся — WS продолжает работать
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => {
      subscription.remove();
    };
  }, [token]);
}

export function sendWsMessage(data: object) {
  if (wsInstance?.readyState === WebSocket.OPEN) {
    wsInstance.send(JSON.stringify(data));
  }
}
