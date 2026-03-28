import type { ServerWebSocket } from "bun";
import type { WsMessage } from "@/schemas";
import { WsMessageSchema } from "@/schemas";
import { verifyAccessToken } from "@/middleware/auth";
import { canonicalUserId, isUserActive } from "@/db/userStatus";
import { setUserOnline, setUserOffline, setTyping, clearTyping } from "@/db/redis";

export interface WsData {
  userId: string;
  role: string;
}

// Карта userId → Set<ws> (один юзер может иметь несколько вкладок)
const clients = new Map<string, Set<ServerWebSocket<WsData>>>();
// Забаненные пользователи — не получают broadcast
const bannedUsers = new Set<string>();

export function markUserBanned(userId: string): void {
  bannedUsers.add(canonicalUserId(userId));
}

export function markUserUnbanned(userId: string): void {
  bannedUsers.delete(canonicalUserId(userId));
}

export function addClient(ws: ServerWebSocket<WsData>): void {
  const { userId } = ws.data;
  if (!clients.has(userId)) clients.set(userId, new Set());
  clients.get(userId)!.add(ws);
}

export function removeClient(ws: ServerWebSocket<WsData>): void {
  const { userId } = ws.data;
  const set = clients.get(userId);
  if (set) {
    set.delete(ws);
    if (set.size === 0) clients.delete(userId);
  }
}

export function broadcast(message: WsMessage, excludeUserId?: string): void {
  const payload = JSON.stringify(message);
  const exclude = excludeUserId ? canonicalUserId(excludeUserId) : undefined;
  for (const [userId, sockets] of clients) {
    if (exclude !== undefined && userId === exclude) continue;
    if (bannedUsers.has(userId)) continue;
    for (const ws of sockets) {
      try {
        ws.send(payload);
      } catch {
        // игнорируем ошибки отправки
      }
    }
  }
}

export function sendToUser(userId: string, message: WsMessage): void {
  const sockets = clients.get(userId);
  if (!sockets) return;
  const payload = JSON.stringify(message);
  for (const ws of sockets) {
    try {
      ws.send(payload);
    } catch {}
  }
}

/** Закрыть все сокеты пользователя (например после бана). */
export function disconnectUserSockets(userId: string): void {
  const sockets = clients.get(canonicalUserId(userId));
  if (!sockets) return;
  for (const ws of [...sockets]) {
    try {
      ws.close(4403, "banned");
    } catch {
      // ignore
    }
  }
}

export function getOnlineCount(): number {
  return clients.size;
}

// WebSocket handlers

export async function wsOpen(ws: ServerWebSocket<WsData>): Promise<void> {
  addClient(ws);
  await setUserOnline(ws.data.userId);
  console.log(`WS connected: ${ws.data.userId} (total: ${getOnlineCount()})`);
}

export async function wsClose(ws: ServerWebSocket<WsData>): Promise<void> {
  removeClient(ws);
  // Если у пользователя не осталось сокетов — он офлайн
  if (!clients.has(ws.data.userId)) {
    await setUserOffline(ws.data.userId);
  }
  console.log(`WS disconnected: ${ws.data.userId}`);
}

export async function wsMessage(
  ws: ServerWebSocket<WsData>,
  raw: string | Buffer
): Promise<void> {
  if (typeof raw !== "string") return;
  // Лимит размера WS сообщения — 16 КБ
  if (raw.length > 16384) return;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return;
  }

  const result = WsMessageSchema.safeParse(parsed);
  if (!result.success) return;

  const msg = result.data;

  switch (msg.type) {
    case "ping":
      ws.send(JSON.stringify({ type: "pong" }));
      break;
    case "typing:start":
      await setTyping(ws.data.userId, msg.payload.chatId);
      broadcast(
        {
          type: "typing:start",
          payload: { userId: ws.data.userId, chatId: msg.payload.chatId },
        },
        ws.data.userId
      );
      break;
    case "typing:stop":
      await clearTyping(ws.data.userId, msg.payload.chatId);
      broadcast(
        {
          type: "typing:stop",
          payload: { userId: ws.data.userId, chatId: msg.payload.chatId },
        },
        ws.data.userId
      );
      break;
    default:
      break;
  }
}

// Апгрейд HTTP → WebSocket с проверкой JWT (из cookie или query param)
export async function upgradeWebSocket(req: Request, server: {
  upgrade(req: Request, options: { data: WsData }): boolean;
}): Promise<Response | undefined> {
  const url = new URL(req.url);

  // Пробуем токен из query, затем из cookie
  let token = url.searchParams.get("token");
  if (!token) {
    const cookieHeader = req.headers.get("cookie") ?? "";
    const match = cookieHeader.match(/(?:^|;\s*)access_token=([^;]+)/);
    const raw = match?.[1];
    token = raw
      ? (() => {
          try {
            return decodeURIComponent(raw);
          } catch {
            return raw;
          }
        })()
      : null;
  }

  if (!token) return new Response("Unauthorized", { status: 401 });

  let payload: { sub: string; role: string };
  try {
    payload = await verifyAccessToken(token) as { sub: string; role: string };
  } catch {
    return new Response("Unauthorized", { status: 401 });
  }

  const sub = canonicalUserId(payload.sub);
  if (!(await isUserActive(sub))) {
    return new Response("Forbidden", { status: 403 });
  }

  const upgraded = server.upgrade(req, {
    data: { userId: sub, role: payload.role },
  });

  if (!upgraded) return new Response("Upgrade failed", { status: 500 });
  return undefined; // Bun ожидает undefined при успешном апгрейде
}
