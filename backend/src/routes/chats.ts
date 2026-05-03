import { sql } from "@/db/client";
import { uploadFile } from "@/db/minio";
import { requireAuth } from "@/middleware/guard";
import { requireModerator } from "@/middleware/guard";
import { ok, err } from "@/utils/response";
import { broadcast, disconnectUserSockets } from "@/ws/hub";
import { z } from "zod";
import crypto from "node:crypto";

const CreateGroupSchema = z.object({
  name: z.string().min(1, "Название обязательно").max(100, "Максимум 100 символов").trim(),
  memberIds: z.array(z.string().uuid()).optional(),
});

const InviteSchema = z.object({
  userIds: z.array(z.string().uuid()).min(1, "Укажите хотя бы одного пользователя"),
});

// POST /api/chats — создать групповой чат (любой авторизованный пользователь)
export async function handleCreateGroup(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  let body: unknown;
  try { body = await req.json(); } catch { return err("Некорректный JSON"); }

  const parsed = CreateGroupSchema.safeParse(body);
  if (!parsed.success) return err(parsed.error.errors[0]?.message ?? "Ошибка");

  const { name, memberIds = [] } = parsed.data;

  // Добавляем колонку created_by если её ещё нет (совместимость с существующей БД)
  await sql`ALTER TABLE chats ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id) ON DELETE SET NULL`;

  const [chat] = await sql`
    INSERT INTO chats (type, name, created_by)
    VALUES ('group', ${name}, ${user.sub})
    RETURNING id, type, name, created_at
  `;

  // Добавляем создателя + указанных участников
  const allMembers = [...new Set([user.sub, ...memberIds])];
  for (const uid of allMembers) {
    await sql`
      INSERT INTO chat_members (chat_id, user_id)
      VALUES (${chat.id}, ${uid})
      ON CONFLICT DO NOTHING
    `;
  }

  return ok({
    chatId: chat.id,
    name: chat.name,
    type: chat.type,
    createdAt: chat.createdAt,
  });
}

// POST /api/chats/:id/invite — пригласить пользователей в группу
// Права: owner/moderator системы ИЛИ создатель группы
export async function handleInviteToGroup(req: Request, chatId: string): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  await sql`ALTER TABLE chats ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id) ON DELETE SET NULL`;

  const [chat] = await sql`
    SELECT id, type, created_by FROM chats WHERE id = ${chatId} AND type = 'group'
  `;
  if (!chat) return err("Группа не найдена", 404);

  const isSysMod = user.role === "owner" || user.role === "moderator";
  const isCreator = chat.createdBy === user.sub;
  if (!isSysMod && !isCreator) return err("Нет прав на приглашение", 403);

  let body: unknown;
  try { body = await req.json(); } catch { return err("Некорректный JSON"); }

  const parsed = InviteSchema.safeParse(body);
  if (!parsed.success) return err(parsed.error.errors[0]?.message ?? "Ошибка");

  for (const uid of parsed.data.userIds) {
    await sql`
      INSERT INTO chat_members (chat_id, user_id)
      VALUES (${chatId}, ${uid})
      ON CONFLICT DO NOTHING
    `;
  }

  return ok({ ok: true });
}

// DELETE /api/chats/:id — удалить групповой чат (owner/moderator)
export async function handleDeleteGroup(req: Request, chatId: string): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const guard = requireModerator(user);
  if (guard) return guard;

  const [chat] = await sql`SELECT id, type FROM chats WHERE id = ${chatId} AND type = 'group'`;
  if (!chat) return err("Группа не найдена", 404);

  // Удаляем участников, сообщения и сам чат
  await sql`DELETE FROM chat_members WHERE chat_id = ${chatId}`;
  await sql`DELETE FROM messages WHERE chat_id = ${chatId}`;
  await sql`DELETE FROM chats WHERE id = ${chatId}`;

  return ok({ ok: true });
}

// DELETE /api/chats/:id/leave — покинуть/скрыть ЛС (удалить себя из участников)
export async function handleLeaveChat(req: Request, chatId: string): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  // Проверяем что чат существует и пользователь в нём
  const [membership] = await sql`
    SELECT cm.chat_id FROM chat_members cm
    JOIN chats c ON c.id = cm.chat_id
    WHERE cm.chat_id = ${chatId} AND cm.user_id = ${user.sub}
  `;
  if (!membership) return err("Чат не найден", 404);

  // Убираем себя из участников — чат пропадёт из сайдбара
  await sql`DELETE FROM chat_members WHERE chat_id = ${chatId} AND user_id = ${user.sub}`;

  return ok({ ok: true });
}

// GET /api/chats/:id/members — список участников группового чата
export async function handleGetGroupMembers(req: Request, chatId: string): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  // Проверяем, что чат — группа
  const [chat] = await sql`SELECT id, type FROM chats WHERE id = ${chatId} AND type = 'group'`;
  if (!chat) return err("Группа не найдена", 404);

  // Проверяем, что пользователь — участник этой группы
  const [isMember] = await sql`
    SELECT 1 FROM chat_members WHERE chat_id = ${chatId} AND user_id = ${user.sub}
  `;
  if (!isMember) return err("Вы не участник этой группы", 403);

  const members = await sql`
    SELECT u.id, u.first_name, u.last_name, u.avatar_url, u.role, u.status
    FROM chat_members cm
    JOIN users u ON u.id = cm.user_id
    WHERE cm.chat_id = ${chatId}
    ORDER BY u.first_name, u.last_name
  `;

  return ok(members);
}

// DELETE /api/chats/:id/members/:userId — удалить участника из группы
// Права: owner/moderator системы ИЛИ создатель группы
export async function handleRemoveGroupMember(req: Request, chatId: string, userId: string): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  await sql`ALTER TABLE chats ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id) ON DELETE SET NULL`;

  const [chat] = await sql`SELECT id, type, created_by FROM chats WHERE id = ${chatId} AND type = 'group'`;
  if (!chat) return err("Группа не найдена", 404);

  const isSysMod = user.role === "owner" || user.role === "moderator";
  const isCreator = chat.createdBy === user.sub;
  if (!isSysMod && !isCreator) return err("Нет прав на удаление участников", 403);

  // Нельзя удалить себя (создателя)
  if (userId === user.sub) return err("Нельзя удалить себя из группы", 400);

  const GROUP_CHAT_ID = "00000000-0000-0000-0000-000000000001";
  if (chatId === GROUP_CHAT_ID) {
    // Общий чат: полное удаление из приложения
    const [target] = await sql`SELECT role FROM users WHERE id = ${userId}`;
    if (target?.role === "owner") return err("Нельзя удалить владельца", 403);

    await sql`UPDATE users SET status = 'deleted' WHERE id = ${userId}`;
    await sql`DELETE FROM refresh_tokens WHERE user_id = ${userId}`;
    await sql`ALTER TABLE chat_members ADD COLUMN IF NOT EXISTS kicked BOOLEAN DEFAULT FALSE`;
    await sql`UPDATE chat_members SET kicked = true WHERE chat_id = ${chatId} AND user_id = ${userId}`;

    broadcast({ type: "user:left", payload: { userId } });
    disconnectUserSockets(userId);
  } else {
    await sql`DELETE FROM chat_members WHERE chat_id = ${chatId} AND user_id = ${userId}`;
  }

  return ok({ ok: true });
}

// POST /api/chats/:id/avatar — загрузить аватарку группы
export async function handleUploadGroupAvatar(req: Request, chatId: string): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  // Добавляем колонки если нет
  await sql`ALTER TABLE chats ADD COLUMN IF NOT EXISTS avatar_url TEXT`;
  await sql`ALTER TABLE chats ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id) ON DELETE SET NULL`;

  const [chat] = await sql`SELECT id, type, created_by FROM chats WHERE id = ${chatId} AND type = 'group'`;
  if (!chat) return err("Группа не найдена", 404);

  // Проверяем что пользователь — участник группы
  const [isMember] = await sql`
    SELECT 1 FROM chat_members WHERE chat_id = ${chatId} AND user_id = ${user.sub}
  `;

  const isSysMod = user.role === "owner" || user.role === "moderator";
  const isCreator = chat.createdBy === user.sub;
  if (!isSysMod && !isCreator && !isMember) return err("Нет прав на изменение аватара", 403);

  const formData = await req.formData();
  const file = formData.get("file");
  if (!file || !(file instanceof File)) return err("Файл не найден");

  const allowed = ["image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(file.type)) return err("Только JPEG, PNG, WebP");
  if (file.size > 5 * 1024 * 1024) return err("Максимум 5 МБ");

  const extMap: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  const ext = extMap[file.type] ?? "jpg";
  const objectName = `group-avatars/${chatId}/${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const url = await uploadFile(objectName, buffer, file.type);

  await sql`UPDATE chats SET avatar_url = ${url} WHERE id = ${chatId}`;

  return ok({ avatarUrl: url });
}
