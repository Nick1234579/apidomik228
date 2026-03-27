import { useEffect, useRef, useCallback } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { useAuthStore } from '../stores/authStore';
import { useChatStore } from '../stores/chatStore';
import type { WsEvent } from '../stores/chatStore';
import { WS_BASE_URL } from '../config';

type EventHandler = (event: WsEvent) => void;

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
      const data = JSON.parse(event.data as string) as WsEvent;
      if (data.type === 'pong') return;
      // Global store handler first
      useChatStore.getState().handleWsEvent(data);
      // Then per-component listeners
      listeners.forEach((handler) => {
        try {
          handler(data);
        } catch {
          // Ignore handler errors
        }
      });
    } catch {
      // Ignore parse errors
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

const noop: EventHandler = () => {};

export function useWebSocket(onEvent?: EventHandler) {
  const token = useAuthStore((s) => s.token);
  const handlerRef = useRef<EventHandler>(onEvent ?? noop);
  handlerRef.current = onEvent ?? noop;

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
        reconnectAttempts = 0;
        connect(token);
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
