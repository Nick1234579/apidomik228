import { sql } from "@/db/client";
import { uploadFile } from "@/db/minio";
import { requireAuth } from "@/middleware/guard";
import { requireModerator, requireOwner } from "@/middleware/guard";
import { BanUserBodySchema, UpdateRoleBodySchema, ReportBodySchema } from "@/schemas";
import { ok, err } from "@/utils/response";
import { broadcast, disconnectUserSockets, markUserBanned, markUserUnbanned } from "@/ws/hub";
import { canonicalUserId } from "@/db/userStatus";
import { getOnlineUsers } from "@/db/redis";
import crypto from "node:crypto";
import { z } from "zod";

// GET /api/users — список всех пользователей
export async function handleGetUsers(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const [rows, onlineIds] = await Promise.all([
    sql`
      SELECT id, email, first_name, last_name, avatar_url, role, status, bio, created_at
      FROM users
      WHERE status != 'deleted'
      ORDER BY role DESC, first_name, last_name
    `,
    getOnlineUsers(),
  ]);

  const onlineSet = new Set(onlineIds);
  return ok(rows.map((r) => ({
    id: r.id,
    email: r.email,
    firstName: r.firstName,
    lastName: r.lastName,
    avatarUrl: r.avatarUrl,
    role: r.role,
    status: r.status,
    bio: r.bio,
    createdAt: r.createdAt,
    isOnline: onlineSet.has(r.id),
  })));
}

// GET /api/users/:id
export async function handleGetUser(
  req: Request,
  userId: string
): Promise<Response> {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;

  const [row] = await sql`
    SELECT id, first_name, last_name, avatar_url, role, status, bio, created_at
    FROM users WHERE id = ${userId} AND status != 'deleted' LIMIT 1
  `;
  if (!row) return err("Пользователь не найден", 404);

  return ok({
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    avatarUrl: row.avatarUrl,
    role: row.role,
    status: row.status,
    bio: row.bio,
    createdAt: row.createdAt,
  });
}

// PATCH /api/users/me — редактировать профиль
export async function handleUpdateProfile(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const body = await req.json() as Record<string, unknown>;
  const schema = z.object({
    firstName: z.string().min(1).max(50).optional(),
    lastName: z.string().min(1).max(50).optional(),
    bio: z.string().max(500).optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return err(parsed.error.errors[0]?.message ?? "Ошибка");

  const { firstName, lastName, bio } = parsed.data;
  const [updated] = await sql`
    UPDATE users SET
      first_name = COALESCE(${firstName ?? null}, first_name),
      last_name  = COALESCE(${lastName ?? null}, last_name),
      bio        = COALESCE(${bio ?? null}, bio)
    WHERE id = ${user.sub}
    RETURNING id, first_name, last_name, avatar_url, role, bio, created_at
  `;

  return ok({
    id: updated.id,
    firstName: updated.firstName,
    lastName: updated.lastName,
    avatarUrl: updated.avatarUrl,
    role: updated.role,
    bio: updated.bio,
    createdAt: updated.createdAt,
  });
}

// POST /api/users/me/avatar — загрузка аватара
export async function handleUploadAvatar(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const formData = await req.formData();
  const file = formData.get("file");
  if (!file || !(file instanceof File)) return err("Файл не найден");

  const allowed = ["image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(file.type)) return err("Только JPEG, PNG, WebP");
  if (file.size > 5 * 1024 * 1024) return err("Максимум 5 МБ");

  const extMap: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  const ext = extMap[file.type] ?? "jpg";
  const objectName = `avatars/${user.sub}/${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const url = await uploadFile(objectName, buffer, file.type);

  await sql`UPDATE users SET avatar_url = ${url} WHERE id = ${user.sub}`;

  return ok({ avatarUrl: url });
}

// POST /api/users/ban — бан пользователя
export async function handleBanUser(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const guard = requireModerator(user);
  if (guard) return guard;

  const body = await req.json();
  const parsed = BanUserBodySchema.safeParse(body);
  if (!parsed.success) return err("Некорректные данные");

  const { userId: rawUserId, reason } = parsed.data;
  const userId = canonicalUserId(rawUserId);
  if (userId === user.sub) return err("Нельзя забанить себя");

  const [target] = await sql`SELECT role FROM users WHERE id = ${userId}::uuid`;
  if (!target) return err("Пользователь не найден", 404);
  if (target.role === "owner") return err("Нельзя забанить владельца", 403);
  if (target.role === "moderator" && user.role !== "owner") {
    return err("Только владелец может забанить модератора", 403);
  }

  await sql`UPDATE users SET status = 'banned' WHERE id = ${userId}::uuid`;
  await sql`DELETE FROM refresh_tokens WHERE user_id = ${userId}::uuid`;
  await sql`
    INSERT INTO ban_log (user_id, moderator_id, action, reason)
    VALUES (${userId}::uuid, ${user.sub}::uuid, 'ban', ${reason ?? null})
  `;

  markUserBanned(userId);
  broadcast({ type: "user:banned", payload: { userId } });
  disconnectUserSockets(userId);
  return ok({ ok: true });
}

// POST /api/users/unban
export async function handleUnbanUser(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const guard = requireModerator(user);
  if (guard) return guard;

  const body = await req.json() as { userId?: string };
  if (!body.userId) return err("userId обязателен");

  await sql`UPDATE users SET status = 'active' WHERE id = ${body.userId}`;
  await sql`
    INSERT INTO ban_log (user_id, moderator_id, action)
    VALUES (${body.userId}, ${user.sub}, 'unban')
  `;
  markUserUnbanned(body.userId);
  return ok({ ok: true });
}

// PATCH /api/users/role — изменить роль
export async function handleUpdateRole(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const guard = requireModerator(user);
  if (guard) return guard;

  const body = await req.json();
  const parsed = UpdateRoleBodySchema.safeParse(body);
  if (!parsed.success) return err("Некорректные данные");

  const { userId, role } = parsed.data;
  if (userId === user.sub) return err("Нельзя изменить собственную роль");
  if (role === "owner") return err("Нельзя назначить владельца через API");

  // Модератор не может менять роль другому модератору или владельцу
  if (user.role === "moderator") {
    const [target] = await sql`SELECT role FROM users WHERE id = ${userId}`;
    if (target && (target.role === "moderator" || target.role === "owner")) {
      return err("Модератор не может менять роль другим модераторам/владельцам");
    }
  }

  await sql`UPDATE users SET role = ${role} WHERE id = ${userId}`;
  return ok({ ok: true });
}

// GET /api/users/direct/:userId — получить или создать приватный чат
export async function handleGetOrCreateDirect(
  req: Request,
  targetUserId: string
): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  if (user.sub === targetUserId) return err("Нельзя написать самому себе");

  // Ищем существующий чат
  const [existing] = await sql`
    SELECT c.id FROM chats c
    JOIN chat_members cm1 ON cm1.chat_id = c.id AND cm1.user_id = ${user.sub}
    JOIN chat_members cm2 ON cm2.chat_id = c.id AND cm2.user_id = ${targetUserId}
    WHERE c.type = 'direct'
    LIMIT 1
  `;

  if (existing) return ok({ chatId: existing.id });

  // Создаём новый чат
  const [chat] = await sql`
    INSERT INTO chats (type) VALUES ('direct') RETURNING id
  `;
  await sql`
    INSERT INTO chat_members (chat_id, user_id) VALUES
      (${chat.id}, ${user.sub}),
      (${chat.id}, ${targetUserId})
  `;

  return ok({ chatId: chat.id });
}

// GET /api/users/owner — получить владельца сообщества
export async function handleGetOwner(req: Request): Promise<Response> {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;

  const [row] = await sql`
    SELECT id, first_name, last_name, avatar_url, bio
    FROM users
    WHERE role = 'owner' AND status = 'active'
    ORDER BY created_at ASC
    LIMIT 1
  `;
  if (!row) return err("Владелец не найден", 404);
  return ok({ id: row.id, firstName: row.firstName, lastName: row.lastName, avatarUrl: row.avatarUrl, bio: row.bio });
}

// GET /api/admin/stats — статистика для панели администратора
export async function handleGetAdminStats(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const guard = requireModerator(user);
  if (guard) return guard;

  const [stats] = await sql`
    SELECT
      (SELECT COUNT(*) FROM messages WHERE is_deleted = FALSE)::int AS total_messages,
      (SELECT COUNT(*) FROM messages WHERE is_deleted = FALSE AND created_at >= NOW() - INTERVAL '1 day')::int AS messages_today,
      (SELECT COUNT(DISTINCT sender_id) FROM messages WHERE is_deleted = FALSE AND created_at >= NOW() - INTERVAL '1 day')::int AS active_users_today
  `;

  return ok({
    totalMessages: stats.totalMessages,
    messagesToday: stats.messagesToday,
    activeUsersToday: stats.activeUsersToday,
  });
}

// GET /api/admin/monthly — статистика регистраций/уходов за последний месяц
export async function handleGetMonthlyStats(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const guard = requireModerator(user);
  if (guard) return guard;

  // Новые пользователи за последние 30 дней (зарегистрировались)
  const [joined] = await sql`
    SELECT COUNT(*)::int AS count
    FROM users
    WHERE created_at >= NOW() - INTERVAL '30 days'
  `;

  // Заблокированные/удалённые за последние 30 дней (ушли/забанены)
  const [left] = await sql`
    SELECT COUNT(*)::int AS count
    FROM users
    WHERE status IN ('banned', 'deleted')
      AND updated_at >= NOW() - INTERVAL '30 days'
  `;

  // Всего активных
  const [active] = await sql`
    SELECT COUNT(*)::int AS count FROM users WHERE status = 'active'
  `;

  return ok({
    joinedThisMonth: joined.count,
    leftThisMonth: left.count,
    totalActive: active.count,
  });
}

// GET /api/chats — список личных чатов (DM) + групповых (кроме системного общего)
export async function handleGetChats(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const GROUP_CHAT_ID = "00000000-0000-0000-0000-000000000001";

  // Личные чаты
  const directRows = await sql`
    SELECT
      c.id AS chat_id,
      u.id AS user_id,
      u.first_name, u.last_name, u.avatar_url, u.role,
      (SELECT content FROM messages WHERE chat_id = c.id ORDER BY created_at DESC LIMIT 1) AS last_message,
      (SELECT created_at FROM messages WHERE chat_id = c.id ORDER BY created_at DESC LIMIT 1) AS last_at
    FROM chats c
    JOIN chat_members cm ON cm.chat_id = c.id AND cm.user_id = ${user.sub}
    JOIN chat_members cm2 ON cm2.chat_id = c.id AND cm2.user_id != ${user.sub}
    JOIN users u ON u.id = cm2.user_id
    WHERE c.type = 'direct'
    ORDER BY last_at DESC NULLS LAST
  `;

  // Групповые чаты (кроме системного общего)
  await sql`ALTER TABLE chats ADD COLUMN IF NOT EXISTS avatar_url TEXT`;
  const groupRows = await sql`
    SELECT
      c.id AS chat_id,
      c.name AS group_name,
      c.avatar_url AS group_avatar_url,
      (SELECT COUNT(*)::int FROM chat_members WHERE chat_id = c.id) AS member_count,
      (SELECT content FROM messages WHERE chat_id = c.id ORDER BY created_at DESC LIMIT 1) AS last_message,
      (SELECT created_at FROM messages WHERE chat_id = c.id ORDER BY created_at DESC LIMIT 1) AS last_at
    FROM chats c
    JOIN chat_members cm ON cm.chat_id = c.id AND cm.user_id = ${user.sub}
    WHERE c.type = 'group' AND c.id != ${GROUP_CHAT_ID}
    ORDER BY last_at DESC NULLS LAST
  `;

  const all = [
    ...directRows.map((r) => ({
      chatId: r.chatId,
      kind: "direct" as const,
      userId: r.userId,
      firstName: r.firstName,
      lastName: r.lastName,
      avatarUrl: r.avatarUrl,
      role: r.role,
      groupName: null as string | null,
      memberCount: 0,
      lastMessage: r.lastMessage,
      lastAt: r.lastAt,
    })),
    ...groupRows.map((r) => ({
      chatId: r.chatId,
      kind: "group" as const,
      userId: null as string | null,
      firstName: null as string | null,
      lastName: null as string | null,
      avatarUrl: r.groupAvatarUrl ?? null,
      role: null as string | null,
      groupName: r.groupName,
      memberCount: r.memberCount,
      lastMessage: r.lastMessage,
      lastAt: r.lastAt,
    })),
  ];

  // Сортировка по последнему сообщению
  all.sort((a, b) => {
    if (!a.lastAt && !b.lastAt) return 0;
    if (!a.lastAt) return 1;
    if (!b.lastAt) return -1;
    return new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime();
  });

  return ok(all);
}

// ===== REPORTS =====

// POST /api/reports — пожаловаться на пользователя/сообщение
export async function handleCreateReport(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const body = await req.json();
  const parsed = ReportBodySchema.safeParse(body);
  if (!parsed.success) return err("Укажите причину жалобы");

  const { reportedUserId, messageId, reason } = parsed.data;
  if (reportedUserId === user.sub) return err("Нельзя пожаловаться на себя");

  const [target] = await sql`SELECT id FROM users WHERE id = ${reportedUserId}::uuid`;
  if (!target) return err("Пользователь не найден", 404);

  await sql`
    INSERT INTO reports (reporter_id, reported_user_id, message_id, reason)
    VALUES (${user.sub}::uuid, ${reportedUserId}::uuid, ${messageId ?? null}, ${reason})
  `;

  return ok({ ok: true });
}

// GET /api/reports — список жалоб (для модераторов)
export async function handleGetReports(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const guard = requireModerator(user);
  if (guard) return guard;

  const rows = await sql`
    SELECT
      r.id, r.reason, r.status, r.created_at,
      r.message_id,
      ru.id AS reported_user_id, ru.first_name AS reported_first_name, ru.last_name AS reported_last_name,
      rp.id AS reporter_id, rp.first_name AS reporter_first_name, rp.last_name AS reporter_last_name
    FROM reports r
    JOIN users ru ON ru.id = r.reported_user_id
    JOIN users rp ON rp.id = r.reporter_id
    ORDER BY r.created_at DESC
    LIMIT 100
  `;

  return ok(rows);
}

// ===== BLOCK =====

// POST /api/users/:id/block — заблокировать пользователя
export async function handleBlockUser(req: Request, blockedId: string): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  if (blockedId === user.sub) return err("Нельзя заблокировать себя");

  const [target] = await sql`SELECT id, role FROM users WHERE id = ${blockedId}::uuid`;
  if (!target) return err("Пользователь не найден", 404);
  if (target.role === "owner") return err("Нельзя заблокировать владельца", 403);

  await sql`
    INSERT INTO blocked_users (blocker_id, blocked_id)
    VALUES (${user.sub}::uuid, ${blockedId}::uuid)
    ON CONFLICT DO NOTHING
  `;

  return ok({ ok: true });
}

// DELETE /api/users/:id/block — разблокировать пользователя
export async function handleUnblockUser(req: Request, blockedId: string): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  await sql`
    DELETE FROM blocked_users
    WHERE blocker_id = ${user.sub}::uuid AND blocked_id = ${blockedId}::uuid
  `;

  return ok({ ok: true });
}

// GET /api/users/blocked — список заблокированных
export async function handleGetBlockedUsers(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const rows = await sql`
    SELECT u.id, u.first_name, u.last_name, u.avatar_url
    FROM blocked_users bu
    JOIN users u ON u.id = bu.blocked_id
    WHERE bu.blocker_id = ${user.sub}::uuid
    ORDER BY bu.created_at DESC
  `;

  return ok(rows);
}
