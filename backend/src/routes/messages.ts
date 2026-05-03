import { sql } from "@/db/client";
import { uploadFile } from "@/db/minio";
import { requireAuth } from "@/middleware/guard";
import { requireModerator } from "@/middleware/guard";
import { PaginationSchema, SendMessageBodySchema } from "@/schemas";
import { ok, err } from "@/utils/response";
import { broadcast, sendToUser } from "@/ws/hub";
import { sendPushToChat } from "@/routes/push";
import crypto from "node:crypto";
import { z } from "zod";

const GROUP_CHAT_ID = "00000000-0000-0000-0000-000000000001";

// GET /api/messages?chatId=...&limit=50&before=uuid
export async function handleGetMessages(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const url = new URL(req.url);
  const chatId = url.searchParams.get("chatId") ?? GROUP_CHAT_ID;
  const pagination = PaginationSchema.parse({
    limit: url.searchParams.get("limit") ?? 50,
    before: url.searchParams.get("before") ?? undefined,
  });

  // Проверяем доступ к чату
  const [member] = await sql`
    SELECT 1 FROM chat_members WHERE chat_id = ${chatId} AND user_id = ${user.sub}
  `;
  // Для общего чата — открыт всем, КРОМЕ кикнутых
  if (chatId === GROUP_CHAT_ID) {
    const [kicked] = await sql`
      SELECT 1 FROM chat_members WHERE chat_id = ${chatId} AND user_id = ${user.sub} AND kicked = true
    `;
    if (kicked) return err("Вы были удалены из общего чата", 403);
  } else if (!member) {
    return err("Нет доступа к этому чату", 403);
  }

  const rows = pagination.before
    ? await sql`
        SELECT
          m.id, m.chat_id, m.sender_id, m.type, m.content, m.image_url,
          m.reply_to_id, m.is_deleted, m.created_at,
          u.first_name AS sender_first_name,
          u.last_name  AS sender_last_name,
          u.avatar_url AS sender_avatar_url,
          u.role       AS sender_role,
          rm.content   AS reply_content,
          ru.first_name AS reply_sender_first_name
        FROM messages m
        LEFT JOIN users u ON u.id = m.sender_id
        LEFT JOIN messages rm ON rm.id = m.reply_to_id
        LEFT JOIN users ru ON ru.id = rm.sender_id
        WHERE m.chat_id = ${chatId}
          AND m.created_at < (SELECT created_at FROM messages WHERE id = ${pagination.before})
        ORDER BY m.created_at DESC
        LIMIT ${pagination.limit}
      `
    : await sql`
        SELECT
          m.id, m.chat_id, m.sender_id, m.type, m.content, m.image_url,
          m.reply_to_id, m.is_deleted, m.created_at,
          u.first_name AS sender_first_name,
          u.last_name  AS sender_last_name,
          u.avatar_url AS sender_avatar_url,
          u.role       AS sender_role,
          rm.content   AS reply_content,
          ru.first_name AS reply_sender_first_name
        FROM messages m
        LEFT JOIN users u ON u.id = m.sender_id
        LEFT JOIN messages rm ON rm.id = m.reply_to_id
        LEFT JOIN users ru ON ru.id = rm.sender_id
        WHERE m.chat_id = ${chatId}
        ORDER BY m.created_at DESC
        LIMIT ${pagination.limit}
      `;

  const reversed = rows.reverse();

  // Загружаем реакции для всех сообщений одним запросом
  const messageIds = reversed.map((r) => r.id);
  let reactionsMap: Record<string, { emoji: string; count: number; hasMyReaction: boolean }[]> = {};
  if (messageIds.length > 0) {
    const reactRows = await sql`
      SELECT message_id, emoji, COUNT(*)::int AS count,
             BOOL_OR(user_id = ${user.sub}) AS has_my_reaction
      FROM reactions
      WHERE message_id IN ${sql(messageIds)}
      GROUP BY message_id, emoji
    `;
    for (const r of reactRows) {
      if (!reactionsMap[r.messageId]) reactionsMap[r.messageId] = [];
      reactionsMap[r.messageId].push({ emoji: r.emoji, count: r.count, hasMyReaction: r.hasMyReaction });
    }
  }

  return ok(reversed.map((r) => ({ ...r, reactions: reactionsMap[r.id] ?? [] })));
}

// POST /api/messages
export async function handleSendMessage(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return err("Некорректный JSON");
  }

  const parsed = SendMessageBodySchema.safeParse(body);
  if (!parsed.success) return err(parsed.error.errors[0]?.message ?? "Ошибка");

  const { chatId, content, replyToId, type } = parsed.data;
  if (type === "text" && !content) return err("Сообщение не может быть пустым");

  // Проверка членства: для общего чата — открыт всем кроме кикнутых
  if (chatId === GROUP_CHAT_ID) {
    const [kicked] = await sql`
      SELECT 1 FROM chat_members WHERE chat_id = ${chatId} AND user_id = ${user.sub} AND kicked = true
    `;
    if (kicked) return err("Вы были удалены из общего чата", 403);
  } else {
    const [member] = await sql`
      SELECT 1 FROM chat_members WHERE chat_id = ${chatId} AND user_id = ${user.sub}
    `;
    if (!member) return err("Нет доступа к этому чату", 403);
  }

  const [message] = await sql`
    INSERT INTO messages (chat_id, sender_id, type, content, reply_to_id)
    VALUES (${chatId}, ${user.sub}, ${type}, ${content ?? null}, ${replyToId ?? null})
    RETURNING id, chat_id, sender_id, type, content, image_url, reply_to_id, is_deleted, created_at
  `;

  // Загружаем данные отправителя
  const [sender] = await sql`
    SELECT first_name, last_name, avatar_url, role FROM users WHERE id = ${user.sub}
  `;

  // Reply preview
  let replyContent = null;
  let replySenderFirstName = null;
  if (replyToId) {
    const [reply] = await sql`
      SELECT m.content, u.first_name
      FROM messages m LEFT JOIN users u ON u.id = m.sender_id
      WHERE m.id = ${replyToId}
    `;
    replyContent = reply?.content ?? null;
    replySenderFirstName = reply?.firstName ?? null;
  }

  const fullMessage = {
    id: message.id,
    chatId: message.chatId,
    senderId: message.senderId,
    type: message.type,
    content: message.content,
    imageUrl: message.imageUrl,
    replyToId: message.replyToId,
    isDeleted: message.isDeleted,
    createdAt: message.createdAt,
    senderFirstName: sender?.firstName ?? null,
    senderLastName: sender?.lastName ?? null,
    senderAvatarUrl: sender?.avatarUrl ?? null,
    senderRole: sender?.role ?? null,
    replyContent,
    replySenderFirstName,
  };

  // Рассылаем по WebSocket — для DM только участникам, для группового всем
  if (chatId === GROUP_CHAT_ID) {
    broadcast({ type: "message:new", payload: fullMessage });
  } else {
    const members = await sql`SELECT user_id FROM chat_members WHERE chat_id = ${chatId}`;
    for (const m of members) {
      sendToUser(m.userId, { type: "message:new", payload: fullMessage });
    }
  }

  // Push уведомления для офлайн-пользователей (не ждём завершения)
  const pushTitle = `${fullMessage.senderFirstName ?? "Кто-то"} написал`;
  const pushBody = type === "image" ? "📸 Фото" : (content ?? "").slice(0, 100);
  sendPushToChat(chatId, user.sub, pushTitle, pushBody).catch(() => {});

  return ok(fullMessage);
}

// POST /api/messages/upload — загрузка фото
export async function handleUploadImage(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const formData = await req.formData();
  const file = formData.get("file");

  if (!file || !(file instanceof File)) return err("Файл не найден");

  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (!allowedTypes.includes(file.type)) return err("Допустимы только изображения");

  const maxSize = 50 * 1024 * 1024; // 50 MB (фронт сжимает перед отправкой)
  if (file.size > maxSize) return err("Файл слишком большой (максимум 50 МБ)");

  const extMap: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
  const ext = extMap[file.type] ?? "jpg";
  const objectName = `messages/${user.sub}/${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const url = await uploadFile(objectName, buffer, file.type);

  return ok({ url });
}

// GET /api/messages/search?q=...&chatId=...
export async function handleSearchMessages(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  const chatId = url.searchParams.get("chatId") ?? GROUP_CHAT_ID;

  if (q.length < 2) return err("Запрос слишком короткий");

  const rows = await sql`
    SELECT
      m.id, m.chat_id, m.sender_id, m.type, m.content, m.created_at, m.is_deleted,
      u.first_name AS sender_first_name, u.last_name AS sender_last_name, u.avatar_url AS sender_avatar_url
    FROM messages m
    LEFT JOIN users u ON u.id = m.sender_id
    WHERE m.chat_id = ${chatId}
      AND m.is_deleted = FALSE
      AND m.type = 'text'
      AND m.content ILIKE ${"%" + q + "%"}
    ORDER BY m.created_at DESC
    LIMIT 30
  `;

  return ok(rows.map((r) => ({
    id: r.id, chatId: r.chatId, senderId: r.senderId,
    type: r.type, content: r.content, createdAt: r.createdAt,
    isDeleted: r.isDeleted,
    senderFirstName: r.senderFirstName, senderLastName: r.senderLastName,
    senderAvatarUrl: r.senderAvatarUrl,
  })));
}

// POST /api/messages/:id/react — поставить/убрать реакцию (toggle)
export async function handleReactMessage(req: Request, messageId: string): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return err("Некорректный JSON");
  }

  const parsed = z.object({ emoji: z.string().min(1).max(10) }).safeParse(body);
  if (!parsed.success) return err("emoji обязателен");

  const { emoji } = parsed.data;

  // Проверяем что сообщение существует и получаем chat_id
  const [msg] = await sql`SELECT id, chat_id FROM messages WHERE id = ${messageId} AND is_deleted = FALSE`;
  if (!msg) return err("Сообщение не найдено", 404);

  // Toggle: если реакция уже есть — удаляем, иначе добавляем
  const [existing] = await sql`
    SELECT id FROM reactions WHERE message_id = ${messageId} AND user_id = ${user.sub} AND emoji = ${emoji}
  `;

  if (existing) {
    await sql`DELETE FROM reactions WHERE message_id = ${messageId} AND user_id = ${user.sub} AND emoji = ${emoji}`;
  } else {
    await sql`
      INSERT INTO reactions (message_id, user_id, emoji)
      VALUES (${messageId}, ${user.sub}, ${emoji})
      ON CONFLICT (message_id, user_id, emoji) DO NOTHING
    `;
  }

  // Получаем актуальные реакции для рассылки
  const reactions = await sql`
    SELECT emoji, COUNT(*)::int AS count,
           BOOL_OR(user_id = ${user.sub}) AS has_my_reaction
    FROM reactions
    WHERE message_id = ${messageId}
    GROUP BY emoji
    ORDER BY count DESC
  `;

  const reactionList = reactions.map((r) => ({
    emoji: r.emoji,
    count: r.count,
    hasMyReaction: r.hasMyReaction,
  }));

  // Рассылаем обновление через WebSocket
  if (msg.chatId === GROUP_CHAT_ID) {
    broadcast({ type: "reaction:update", payload: { messageId, reactions: reactionList } });
  } else {
    const members = await sql`SELECT user_id FROM chat_members WHERE chat_id = ${msg.chatId}`;
    for (const m of members) {
      sendToUser(m.userId, { type: "reaction:update", payload: { messageId, reactions: reactionList } });
    }
  }

  return ok(reactionList);
}

// GET /api/messages/:id/reactions — получить реакции для сообщения
export async function handleGetReactions(req: Request, messageId: string): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const [msg] = await sql`SELECT id FROM messages WHERE id = ${messageId}`;
  if (!msg) return err("Сообщение не найдено", 404);

  const reactions = await sql`
    SELECT emoji, COUNT(*)::int AS count,
           BOOL_OR(user_id = ${user.sub}) AS has_my_reaction
    FROM reactions
    WHERE message_id = ${messageId}
    GROUP BY emoji
    ORDER BY count DESC
  `;

  return ok(reactions.map((r) => ({
    emoji: r.emoji,
    count: r.count,
    hasMyReaction: r.hasMyReaction,
  })));
}

// POST /api/messages/:id/pin — закрепить сообщение (модератор+)
export async function handlePinMessage(req: Request, messageId: string): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const guard = requireModerator(user);
  if (guard) return guard;

  const [msg] = await sql`SELECT id, chat_id FROM messages WHERE id = ${messageId}`;
  if (!msg) return err("Сообщение не найдено", 404);

  const [pinned] = await sql`
    UPDATE messages SET is_pinned = TRUE, pinned_by = ${user.sub}
    WHERE id = ${messageId} RETURNING id, is_pinned
  `;

  broadcast({ type: "message:pinned", payload: { messageId, chatId: msg.chatId } });
  return ok(pinned);
}

// POST /api/messages/:id/unpin
export async function handleUnpinMessage(req: Request, messageId: string): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const guard = requireModerator(user);
  if (guard) return guard;

  await sql`UPDATE messages SET is_pinned = FALSE, pinned_by = NULL WHERE id = ${messageId}`;
  const [msg] = await sql`SELECT chat_id FROM messages WHERE id = ${messageId}`;

  broadcast({ type: "message:unpinned", payload: { messageId, chatId: msg?.chatId } });
  return ok({ ok: true });
}

// GET /api/messages/pinned?chatId=...
export async function handleGetPinned(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const url = new URL(req.url);
  const chatId = url.searchParams.get("chatId") ?? GROUP_CHAT_ID;

  const rows = await sql`
    SELECT m.id, m.chat_id, m.content, m.type, m.image_url, m.created_at,
           u.first_name AS sender_first_name, u.last_name AS sender_last_name
    FROM messages m
    LEFT JOIN users u ON u.id = m.sender_id
    WHERE m.chat_id = ${chatId} AND m.is_pinned = TRUE AND m.is_deleted = FALSE
    ORDER BY m.created_at DESC
    LIMIT 5
  `;

  return ok(rows);
}

// POST /api/messages/read — отметить прочитанным
export async function handleMarkRead(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  let body: { chatId?: string };
  try { body = await req.json(); } catch { return err("Некорректный JSON"); }
  if (!body.chatId) return err("chatId обязателен");

  const [row] = await sql`
    INSERT INTO message_reads (user_id, chat_id, last_read_at)
    VALUES (${user.sub}, ${body.chatId}, NOW())
    ON CONFLICT (user_id, chat_id) DO UPDATE SET last_read_at = NOW()
    RETURNING last_read_at
  `;

  // Бродкастим остальным участникам чата
  broadcast({
    type: "message:read",
    payload: {
      chatId: body.chatId,
      userId: user.sub,
      lastReadAt: row.lastReadAt?.toISOString?.() ?? new Date().toISOString(),
    },
  } as any, user.sub);

  return ok({ ok: true });
}

// GET /api/messages/read-status — кто когда прочитал чат
export async function handleGetReadStatus(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const url = new URL(req.url);
  const chatId = url.searchParams.get("chatId");
  if (!chatId) return err("chatId обязателен");

  // Проверяем что пользователь является участником чата
  const [membership] = await sql`
    SELECT 1 FROM chat_members WHERE chat_id = ${chatId} AND user_id = ${user.sub}
  `;
  if (!membership) return err("Нет доступа к этому чату", 403);

  const rows = await sql`
    SELECT user_id, last_read_at
    FROM message_reads
    WHERE chat_id = ${chatId}
  `;

  const result: Record<string, string> = {};
  for (const r of rows) {
    result[r.userId] = r.lastReadAt?.toISOString?.() ?? '';
  }
  return ok(result);
}

// GET /api/messages/unread — количество непрочитанных по чатам
export async function handleGetUnread(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const rows = await sql`
    SELECT
      m.chat_id,
      COUNT(*)::int AS count
    FROM messages m
    LEFT JOIN message_reads mr ON mr.chat_id = m.chat_id AND mr.user_id = ${user.sub}
    WHERE m.sender_id != ${user.sub}
      AND m.is_deleted = FALSE
      AND (mr.last_read_at IS NULL OR m.created_at > mr.last_read_at)
      AND (
        m.chat_id = ${GROUP_CHAT_ID}
        OR EXISTS (SELECT 1 FROM chat_members cm WHERE cm.chat_id = m.chat_id AND cm.user_id = ${user.sub})
      )
    GROUP BY m.chat_id
  `;

  const result: Record<string, number> = {};
  for (const r of rows) result[r.chatId] = r.count;
  return ok(result);
}

// PATCH /api/messages/:id — редактировать сообщение
export async function handleEditMessage(
  req: Request,
  messageId: string
): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return err("Некорректный JSON");
  }

  const parsed = z.object({ content: z.string().min(1).max(4000) }).safeParse(body);
  if (!parsed.success) return err(parsed.error.errors[0]?.message ?? "Ошибка");

  const { content } = parsed.data;

  const [message] = await sql`
    SELECT id, chat_id, sender_id, is_deleted FROM messages WHERE id = ${messageId}
  `;
  if (!message) return err("Сообщение не найдено", 404);
  if (message.isDeleted) return err("Нельзя редактировать удалённое сообщение");

  // Только автор или модератор
  const isOwn = message.senderId === user.sub;
  const isMod = user.role === "owner" || user.role === "moderator";
  if (!isOwn && !isMod) return err("Нет прав", 403);

  // Добавляем updated_at если его нет (idempotent ALTER)
  await sql`
    ALTER TABLE messages ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ
  `;

  const [updated] = await sql`
    UPDATE messages
    SET content = ${content}, updated_at = NOW()
    WHERE id = ${messageId}
    RETURNING id, chat_id, sender_id, type, content, image_url, reply_to_id, is_deleted, created_at, updated_at
  `;

  const editPayload = {
    id: updated.id,
    chatId: updated.chatId,
    content: updated.content,
    updatedAt: updated.updatedAt,
  };

  if (message.chatId === GROUP_CHAT_ID) {
    broadcast({ type: "message:edit", payload: editPayload } as any);
  } else {
    const members = await sql`SELECT user_id FROM chat_members WHERE chat_id = ${message.chatId}`;
    for (const m of members) {
      sendToUser(m.userId, { type: "message:edit", payload: editPayload } as any);
    }
  }

  return ok(editPayload);
}

// DELETE /api/messages/:id
export async function handleDeleteMessage(
  req: Request,
  messageId: string
): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const [message] = await sql`
    SELECT id, chat_id, sender_id, is_deleted FROM messages WHERE id = ${messageId}
  `;
  if (!message) return err("Сообщение не найдено", 404);
  if (message.isDeleted) return err("Уже удалено");

  // Своё сообщение или модератор
  const isOwn = message.senderId === user.sub;
  const isMod = user.role === "owner" || user.role === "moderator";
  if (!isOwn && !isMod) return err("Нет прав", 403);

  await sql`
    UPDATE messages
    SET is_deleted = TRUE, deleted_by = ${user.sub}, deleted_at = NOW()
    WHERE id = ${messageId}
  `;

  broadcast({
    type: "message:deleted",
    payload: { messageId, chatId: message.chatId },
  });

  return ok({ ok: true });
}
