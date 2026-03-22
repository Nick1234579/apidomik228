import webpush from "web-push";
import { sql } from "@/db/client";
import { requireAuth } from "@/middleware/guard";
import { ok, err } from "@/utils/response";

const VAPID_PUBLIC_KEY = process.env["VAPID_PUBLIC_KEY"] ?? "";
const VAPID_PRIVATE_KEY = process.env["VAPID_PRIVATE_KEY"] ?? "";

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(
    "mailto:admin@apidome.ru",
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );
}

// POST /api/push/subscribe
export async function handlePushSubscribe(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  let body: { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  try { body = await req.json(); } catch { return err("Некорректный JSON"); }

  const { endpoint, keys } = body;
  if (!endpoint || !keys?.p256dh || !keys?.auth) return err("Неверные данные подписки");

  await sql`
    INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth)
    VALUES (${user.sub}, ${endpoint}, ${keys.p256dh}, ${keys.auth})
    ON CONFLICT (user_id, endpoint) DO UPDATE SET p256dh = ${keys.p256dh}, auth = ${keys.auth}
  `;

  return ok({ ok: true });
}

// DELETE /api/push/subscribe
export async function handlePushUnsubscribe(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  let body: { endpoint?: string };
  try { body = await req.json(); } catch { return err("Некорректный JSON"); }

  if (!body.endpoint) return err("endpoint обязателен");

  await sql`
    DELETE FROM push_subscriptions WHERE user_id = ${user.sub} AND endpoint = ${body.endpoint}
  `;

  return ok({ ok: true });
}

// Утилита: отправить push конкретному пользователю
export async function sendPushToUser(
  userId: string,
  title: string,
  body: string,
  data?: Record<string, unknown>
): Promise<void> {
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return;

  const subs = await sql`
    SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ${userId}
  `;

  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify({ title, body, data: data ?? {}, icon: "/icons/icon-192.png" })
      );
    } catch (e: any) {
      // Если подписка устарела — удаляем
      if (e?.statusCode === 410 || e?.statusCode === 404) {
        await sql`DELETE FROM push_subscriptions WHERE endpoint = ${sub.endpoint}`;
      }
    }
  }
}

// Утилита: отправить push всем участникам чата (кроме отправителя)
export async function sendPushToChat(
  chatId: string,
  excludeUserId: string,
  title: string,
  body: string
): Promise<void> {
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return;

  // Для группового чата — всем кто подписан
  const GROUP_CHAT_ID = "00000000-0000-0000-0000-000000000001";

  let userIds: string[];
  if (chatId === GROUP_CHAT_ID) {
    const rows = await sql`
      SELECT DISTINCT user_id FROM push_subscriptions WHERE user_id != ${excludeUserId}
    `;
    userIds = rows.map((r: any) => r.userId);
  } else {
    const rows = await sql`
      SELECT user_id FROM chat_members WHERE chat_id = ${chatId} AND user_id != ${excludeUserId}
    `;
    userIds = rows.map((r: any) => r.userId);
  }

  await Promise.allSettled(userIds.map((uid) => sendPushToUser(uid, title, body)));
}
