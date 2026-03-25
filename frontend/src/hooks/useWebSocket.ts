import { useEffect, useRef, useCallback } from "react";
import type { WsEvent } from "@/types";
import { useChatStore } from "@/stores/chatStore";

// Динамический WS URL — берём хост из текущей страницы
const WS_URL = import.meta.env["VITE_WS_URL"] ||
  `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws`;

// Глобальный синглтон WS — не пересоздаётся при навигации
let globalWs: WebSocket | null = null;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let mountCount = 0; // счётчик активных компонентов

interface UseWebSocketOptions {
  token?: string | null;
  onEvent?: (event: WsEvent) => void;
}

export function useWebSocket({ onEvent }: UseWebSocketOptions = {}) {
  const handleWsEvent = useChatStore((s) => s.handleWsEvent);
  const handleWsEventRef = useRef(handleWsEvent);
  handleWsEventRef.current = handleWsEvent;
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  const connect = useCallback(() => {
    if (globalWs && (globalWs.readyState === WebSocket.OPEN || globalWs.readyState === WebSocket.CONNECTING)) return;
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }

    globalWs = new WebSocket(WS_URL);

    globalWs.onopen = () => {
      if (pingTimer) clearInterval(pingTimer);
      pingTimer = setInterval(() => {
        if (globalWs?.readyState === WebSocket.OPEN) {
          globalWs.send(JSON.stringify({ type: "ping" }));
        }
      }, 30_000);
    };

    globalWs.onmessage = (e) => {
      let data: WsEvent;
      try { data = JSON.parse(e.data as string) as WsEvent; } catch { return; }
      handleWsEventRef.current(data);
      onEventRef.current?.(data);
    };

    globalWs.onclose = () => {
      if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
      // Переподключаемся только если есть активные компоненты
      if (mountCount > 0) {
        reconnectTimer = setTimeout(connect, 5_000);
      }
    };

    globalWs.onerror = () => { globalWs?.close(); };
  }, []);

  useEffect(() => {
    mountCount++;
    connect();
    return () => {
      mountCount--;
      // Не закрываем соединение при навигации — оно глобальное
    };
  }, [connect]);

  const sendEvent = useCallback((event: WsEvent) => {
    if (globalWs?.readyState === WebSocket.OPEN) {
      globalWs.send(JSON.stringify(event));
    }
  }, []);

  return { sendEvent };
}
