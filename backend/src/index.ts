import { checkDbConnection, sql } from "@/db/client";
import { checkRedisConnection } from "@/db/redis";
import { initMinio } from "@/db/minio";
import { wsOpen, wsClose, wsMessage, upgradeWebSocket } from "@/ws/hub";
import { corsForRequest, err } from "@/utils/response";

// Routes
import {
  handleAuthRegister,
  handleAuthLogin,
  handleAuthRefresh,
  handleAuthLogout,
  handleAuthMe,
  handleAuthRecovery,
  handleDeleteAccount,
} from "@/routes/auth";
import {
  handleGetMessages,
  handleSendMessage,
  handleUploadImage,
  handleDeleteMessage,
  handleEditMessage,
  handlePinMessage,
  handleUnpinMessage,
  handleGetPinned,
  handleMarkRead,
  handleGetUnread,
  handleGetReadStatus,
  handleSearchMessages,
  handleReactMessage,
  handleGetReactions,
} from "@/routes/messages";
import { handlePushSubscribe, handlePushUnsubscribe } from "@/routes/push";
import { handleCreateGroup, handleInviteToGroup, handleGetGroupMembers, handleRemoveGroupMember, handleDeleteGroup, handleLeaveChat, handleUploadGroupAvatar } from "@/routes/chats";
import {
  handleGetUsers,
  handleGetUser,
  handleUpdateProfile,
  handleUploadAvatar,
  handleBanUser,
  handleUnbanUser,
  handleUpdateRole,
  handleGetOrCreateDirect,
  handleGetChats,
  handleGetOwner,
  handleGetAdminStats,
  handleGetMonthlyStats,
  handleCreateReport,
  handleGetReports,
  handleBlockUser,
  handleUnblockUser,
  handleGetBlockedUsers,
} from "@/routes/users";

const PORT = Number(process.env["PORT"] ?? 3000);
// ===== ROUTER =====

async function router(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method;

  try {
    // CORS preflight
    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsForRequest(req) });
    }

    // WebSocket upgrade
    if (path === "/ws") {
      return (await upgradeWebSocket(req, server)) ?? new Response(null, { status: 101 });
    }

    const handle = await dispatch(req, path, method);
    const corsHeaders = corsForRequest(req);
    const headers = new Headers();
    handle.headers.forEach((value, name) => {
      headers.append(name, value);
    });
    for (const [k, v] of Object.entries(corsHeaders)) {
      headers.set(k, v);
    }
    return new Response(handle.body, { status: handle.status, headers });
  } catch (e) {
    console.error("router:", e);
    const message = e instanceof Error ? e.message : "Внутренняя ошибка";
    const handle = err(message, 500);
    const corsHeaders = corsForRequest(req);
    const headers = new Headers();
    handle.headers.forEach((value, name) => {
      headers.append(name, value);
    });
    for (const [k, v] of Object.entries(corsHeaders)) {
      headers.set(k, v);
    }
    return new Response(handle.body, { status: handle.status, headers });
  }
}

async function dispatch(req: Request, path: string, method: string): Promise<Response> {
  // Simple API health (used by mobile NetworkStatus)
  if (path === "/api/health") {
    if (method === "HEAD") return new Response(null, { status: 200 });
    if (method === "GET") return new Response(JSON.stringify({ ok: true, ts: new Date().toISOString() }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  // Auth
  if (path === "/api/auth/register" && method === "POST") return handleAuthRegister(req);
  if (path === "/api/auth/login" && method === "POST") return handleAuthLogin(req);
  if (path === "/api/auth/refresh" && method === "POST") return handleAuthRefresh(req);
  if (path === "/api/auth/logout" && method === "POST") return handleAuthLogout(req);
  if (path === "/api/auth/me" && method === "GET") return handleAuthMe(req);
  if (path === "/api/auth/recovery" && method === "POST") return handleAuthRecovery(req);
  if (path === "/api/auth/account" && method === "DELETE") return handleDeleteAccount(req);

  // Messages
  if (path === "/api/messages" && method === "GET") return handleGetMessages(req);
  if (path === "/api/messages" && method === "POST") return handleSendMessage(req);
  if (path === "/api/messages/upload" && method === "POST") return handleUploadImage(req);

  // Messages — спецмаршруты до /:id
  if (path === "/api/messages/pinned" && method === "GET") return handleGetPinned(req);
  if (path === "/api/messages/unread" && method === "GET") return handleGetUnread(req);
  if (path === "/api/messages/read-status" && method === "GET") return handleGetReadStatus(req);
  if (path === "/api/messages/read" && method === "POST") return handleMarkRead(req);
  if (path === "/api/messages/search" && method === "GET") return handleSearchMessages(req);

  // Messages /:id
  const msgMatch = path.match(/^\/api\/messages\/([0-9a-fA-F-]{36})$/);
  if (msgMatch?.[1]) {
    if (method === "DELETE") return handleDeleteMessage(req, msgMatch[1]);
    if (method === "PATCH") return handleEditMessage(req, msgMatch[1]);
    if (method === "POST") {
      const url = new URL(req.url);
      if (url.pathname.endsWith("/pin")) return handlePinMessage(req, msgMatch[1]);
      if (url.pathname.endsWith("/unpin")) return handleUnpinMessage(req, msgMatch[1]);
    }
  }

  // Messages /:id/pin и /unpin
  const pinMatch = path.match(/^\/api\/messages\/([0-9a-fA-F-]{36})\/(pin|unpin)$/);
  if (pinMatch?.[1] && method === "POST") {
    if (pinMatch[2] === "pin") return handlePinMessage(req, pinMatch[1]);
    if (pinMatch[2] === "unpin") return handleUnpinMessage(req, pinMatch[1]);
  }

  // Messages /:id/react и /:id/reactions
  const reactMatch = path.match(/^\/api\/messages\/([0-9a-fA-F-]{36})\/(react|reactions)$/);
  if (reactMatch?.[1]) {
    if (reactMatch[2] === "react" && method === "POST") return handleReactMessage(req, reactMatch[1]);
    if (reactMatch[2] === "reactions" && method === "GET") return handleGetReactions(req, reactMatch[1]);
  }

  // Chats
  if (path === "/api/chats" && method === "GET") return handleGetChats(req);
  if (path === "/api/chats" && method === "POST") return handleCreateGroup(req);

  // Chats /:id — удалить группу
  const chatIdMatch = path.match(/^\/api\/chats\/([0-9a-fA-F-]{36})$/);
  if (chatIdMatch?.[1] && method === "DELETE") return handleDeleteGroup(req, chatIdMatch[1]);

  // Chats /:id/leave — покинуть/скрыть чат
  const leaveMatch = path.match(/^\/api\/chats\/([0-9a-fA-F-]{36})\/leave$/);
  if (leaveMatch?.[1] && method === "DELETE") return handleLeaveChat(req, leaveMatch[1]);

  // Chats /:id/members
  const membersMatch = path.match(/^\/api\/chats\/([0-9a-fA-F-]{36})\/members$/);
  if (membersMatch?.[1] && method === "GET") return handleGetGroupMembers(req, membersMatch[1]);

  // Chats /:id/members/:userId — удалить участника
  const removeMemberMatch = path.match(/^\/api\/chats\/([0-9a-fA-F-]{36})\/members\/([0-9a-fA-F-]{36})$/);
  if (removeMemberMatch?.[1] && removeMemberMatch?.[2] && method === "DELETE")
    return handleRemoveGroupMember(req, removeMemberMatch[1], removeMemberMatch[2]);

  // Chats /:id/invite
  const inviteMatch = path.match(/^\/api\/chats\/([0-9a-fA-F-]{36})\/invite$/);
  if (inviteMatch?.[1] && method === "POST") return handleInviteToGroup(req, inviteMatch[1]);

  // Chats /:id/avatar
  const chatAvatarMatch = path.match(/^\/api\/chats\/([0-9a-fA-F\\-]+)\/avatar$/);
  if (chatAvatarMatch?.[1] && method === "POST") return handleUploadGroupAvatar(req, chatAvatarMatch[1]);

  // Users
  if (path === "/api/users/owner" && method === "GET") return handleGetOwner(req);
  if (path === "/api/users" && method === "GET") return handleGetUsers(req);
  if (path === "/api/users/me" && method === "PATCH") return handleUpdateProfile(req);
  if (path === "/api/users/me/avatar" && method === "POST") return handleUploadAvatar(req);
  if (path === "/api/users/ban" && method === "POST") return handleBanUser(req);
  if (path === "/api/users/unban" && method === "POST") return handleUnbanUser(req);
  if (path === "/api/users/role" && method === "PATCH") return handleUpdateRole(req);
  if (path === "/api/admin/stats" && method === "GET") return handleGetAdminStats(req);
  if (path === "/api/admin/monthly" && method === "GET") return handleGetMonthlyStats(req);

  // Users /:id
  const userMatch = path.match(/^\/api\/users\/([0-9a-fA-F-]{36})$/);
  if (userMatch?.[1] && method === "GET") return handleGetUser(req, userMatch[1]);

  // Blocked users
  if (path === "/api/users/blocked" && method === "GET") return handleGetBlockedUsers(req);

  // Block/unblock user
  const blockMatch = path.match(/^\/api\/users\/([0-9a-fA-F-]{36})\/block$/);
  if (blockMatch?.[1]) {
    if (method === "POST") return handleBlockUser(req, blockMatch[1]);
    if (method === "DELETE") return handleUnblockUser(req, blockMatch[1]);
  }

  // Direct chat
  const directMatch = path.match(/^\/api\/users\/direct\/([0-9a-fA-F-]{36})$/);
  if (directMatch?.[1] && method === "GET") return handleGetOrCreateDirect(req, directMatch[1]);

  // Reports
  if (path === "/api/reports" && method === "POST") return handleCreateReport(req);
  if (path === "/api/reports" && method === "GET") return handleGetReports(req);

  // Push notifications
  if (path === "/api/push/subscribe" && method === "POST") return handlePushSubscribe(req);
  if (path === "/api/push/subscribe" && method === "DELETE") return handlePushUnsubscribe(req);

  // Online count
  if (path === "/api/online" && method === "GET") {
    const auth = await (await import("@/middleware/guard")).requireAuth(req);
    if (auth instanceof Response) return auth;
    const { getOnlineCount } = await import("@/ws/hub");
    return new Response(JSON.stringify({ ok: true, data: { count: getOnlineCount() } }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  // Online user IDs
  if (path === "/api/users/online" && method === "GET") {
    const auth = await (await import("@/middleware/guard")).requireAuth(req);
    if (auth instanceof Response) return auth;
    const { getOnlineUsers } = await import("@/db/redis");
    const ids = await getOnlineUsers();
    return new Response(JSON.stringify({ ok: true, data: ids }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  // Admin system info
  if (path === "/api/admin/system" && method === "GET") {
    const auth = await (await import("@/middleware/guard")).requireAuth(req);
    if (auth instanceof Response) return auth;
    const uptimeSec = Math.floor(process.uptime());
    const h = Math.floor(uptimeSec / 3600);
    const m = Math.floor((uptimeSec % 3600) / 60);
    const s = uptimeSec % 60;
    const uptime = `${h}ч ${m}м ${s}с`;
    return new Response(JSON.stringify({ ok: true, data: { uptime, version: "1.0.0" } }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  // Health
  if (path === "/health") {
    return new Response(JSON.stringify({ ok: true, ts: new Date().toISOString() }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  console.log(`⚠️ 404 — ${method} ${path}`);
  return err("Маршрут не найден", 404);
}

// ===== REFRESH TOKEN CLEANUP =====

async function cleanupExpiredTokens(): Promise<void> {
  try {
    const result = await sql`DELETE FROM refresh_tokens WHERE expires_at < NOW()`;
    const count = result.count ?? 0;
    if (count > 0) console.log(`🧹 Удалено просроченных refresh токенов: ${count}`);
  } catch (e) {
    console.error("Ошибка очистки refresh токенов:", e);
  }
}

// ===== STARTUP =====

await checkDbConnection();
await checkRedisConnection();
await initMinio();

// Миграция: колонка kicked для кика из общего чата
await sql`ALTER TABLE chat_members ADD COLUMN IF NOT EXISTS kicked BOOLEAN DEFAULT FALSE`;

// Очистка просроченных токенов при запуске и каждые 6 часов
await cleanupExpiredTokens();
setInterval(cleanupExpiredTokens, 6 * 60 * 60 * 1000);

const server = Bun.serve({
  port: PORT,
  fetch: router,
  websocket: {
    open: wsOpen,
    close: wsClose,
    message: wsMessage,
    idleTimeout: 120,
    perMessageDeflate: true,
  },
});

console.log(`🐝 Апи Домик backend запущен на порту ${PORT}`);
