import { sql } from "@/db/client";
import {
  RegisterBodySchema,
  LoginBodySchema,
} from "@/schemas";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  extractRefreshToken,
  setCookies,
  clearCookies,
} from "@/middleware/auth";
import { requireAuth } from "@/middleware/guard";
import { ok, err, withCookies } from "@/utils/response";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";

const GROUP_CHAT_ID = "00000000-0000-0000-0000-000000000001";

export async function handleAuthRegister(req: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return err("Некорректный JSON");
  }

  const parsed = RegisterBodySchema.safeParse(body);
  if (!parsed.success) {
    return err(parsed.error.errors[0]?.message ?? "Ошибка валидации");
  }
  const { email, password, firstName, lastName } = parsed.data;

  // Проверяем уникальность email
  const existing = await sql`
    SELECT id FROM users WHERE email = ${email} LIMIT 1
  `;
  if (existing.length > 0) {
    return err("Email уже зарегистрирован", 409);
  }

  // Хешируем пароль
  const hash = await bcrypt.hash(password, 12);

  // Создаём пользователя
  const [user] = await sql`
    INSERT INTO users (email, password, first_name, last_name, role)
    VALUES (${email}, ${hash}, ${firstName}, ${lastName}, 'member')
    RETURNING id, email, first_name, last_name, avatar_url, role, status, bio, created_at, updated_at
  `;

  // Добавляем в общий чат
  await sql`
    INSERT INTO chat_members (chat_id, user_id)
    VALUES (${GROUP_CHAT_ID}, ${user.id})
    ON CONFLICT DO NOTHING
  `;

  // Выпускаем токены
  const accessToken = await signAccessToken({ sub: user.id, role: user.role });
  const refreshToken = await signRefreshToken(user.id);

  // Сохраняем refresh token в БД
  const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await sql`
    INSERT INTO refresh_tokens (user_id, token_hash, expires_at, ip, user_agent)
    VALUES (${user.id}, ${tokenHash}, ${expiresAt},
      ${req.headers.get("x-forwarded-for") ?? ""},
      ${req.headers.get("user-agent") ?? ""})
  `;

  const res = ok({
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatarUrl: user.avatarUrl,
      role: user.role,
      bio: user.bio,
      createdAt: user.createdAt,
    },
    accessToken,
    refreshToken,
  });
  return withCookies(res, setCookies(accessToken, refreshToken));
}

export async function handleAuthLogin(req: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return err("Некорректный JSON");
  }

  const parsed = LoginBodySchema.safeParse(body);
  if (!parsed.success) return err("Некорректные данные");

  const { email, password } = parsed.data;

  const [user] = await sql`
    SELECT id, email, password, first_name, last_name, avatar_url, role, status, bio, created_at
    FROM users WHERE email = ${email} LIMIT 1
  `;

  if (!user) return err("Неверный email или пароль", 401);
  if (user.status === "banned") return err("Аккаунт заблокирован", 403);
  if (user.status === "deleted") return err("Аккаунт удалён", 403);

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return err("Неверный email или пароль", 401);

  const accessToken = await signAccessToken({ sub: user.id, role: user.role });
  const refreshToken = await signRefreshToken(user.id);

  const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await sql`
    INSERT INTO refresh_tokens (user_id, token_hash, expires_at, ip, user_agent)
    VALUES (${user.id}, ${tokenHash}, ${expiresAt},
      ${req.headers.get("x-forwarded-for") ?? ""},
      ${req.headers.get("user-agent") ?? ""})
  `;

  const res = ok({
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatarUrl: user.avatarUrl,
      role: user.role,
      bio: user.bio,
      createdAt: user.createdAt,
    },
    accessToken,
    refreshToken,
  });
  return withCookies(res, setCookies(accessToken, refreshToken));
}

export async function handleAuthRefresh(req: Request): Promise<Response> {
  // Мобилка шлёт через заголовок, веб — через cookie
  const refreshToken = req.headers.get("x-refresh-token") ?? extractRefreshToken(req);
  if (!refreshToken) return err("Нет refresh токена", 401);

  let userId: string;
  try {
    userId = await verifyRefreshToken(refreshToken);
  } catch {
    return err("Недействительный refresh токен", 401);
  }

  const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
  const [stored] = await sql`
    SELECT id FROM refresh_tokens
    WHERE token_hash = ${tokenHash} AND user_id = ${userId} AND expires_at > NOW()
    LIMIT 1
  `;
  if (!stored) return err("Refresh токен не найден или истёк", 401);

  const [user] = await sql`
    SELECT id, role, status FROM users WHERE id = ${userId} LIMIT 1
  `;
  if (!user || user.status !== "active") return err("Пользователь недоступен", 403);

  // Ротация токенов
  await sql`DELETE FROM refresh_tokens WHERE token_hash = ${tokenHash}`;

  const newAccess = await signAccessToken({ sub: user.id, role: user.role });
  const newRefresh = await signRefreshToken(user.id);
  const newHash = crypto.createHash("sha256").update(newRefresh).digest("hex");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await sql`
    INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
    VALUES (${user.id}, ${newHash}, ${expiresAt})
  `;

  const res = ok({ accessToken: newAccess, refreshToken: newRefresh });
  return withCookies(res, setCookies(newAccess, newRefresh));
}

export async function handleAuthLogout(req: Request): Promise<Response> {
  const refreshToken = extractRefreshToken(req);
  if (refreshToken) {
    const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
    await sql`DELETE FROM refresh_tokens WHERE token_hash = ${tokenHash}`;
  }
  const res = ok({ ok: true });
  return withCookies(res, clearCookies());
}

// POST /api/auth/recovery — сброс пароля через секретный ключ
export async function handleAuthRecovery(req: Request): Promise<Response> {
  let body: unknown;
  try { body = await req.json(); } catch { return err("Некорректный JSON"); }

  const { recoveryKey, email, newPassword } = body as any;

  if (!recoveryKey || !email || !newPassword) {
    return err("Заполните все поля");
  }

  const serverKey = process.env["RECOVERY_KEY"];
  if (!serverKey) return err("Восстановление не настроено на сервере", 503);
  if (recoveryKey !== serverKey) return err("Неверный ключ восстановления", 403);

  if (typeof newPassword !== "string" || newPassword.length < 6) {
    return err("Пароль должен быть не менее 6 символов");
  }

  const [user] = await sql`SELECT id, email FROM users WHERE email = ${email} LIMIT 1`;
  if (!user) return err("Пользователь с таким email не найден", 404);

  const hash = await bcrypt.hash(newPassword, 12);
  await sql`UPDATE users SET password = ${hash} WHERE id = ${user.id}`;

  // Удаляем все refresh токены пользователя (разлогин со всех устройств)
  await sql`DELETE FROM refresh_tokens WHERE user_id = ${user.id}`;

  return ok({ ok: true, message: "Пароль успешно сброшен. Войдите с новым паролем." });
}

// DELETE /api/auth/account — пользователь удаляет свой аккаунт
export async function handleDeleteAccount(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  // Владелец не может удалить себя (иначе сайт останется без админа)
  const [row] = await sql`SELECT role FROM users WHERE id = ${user.sub} LIMIT 1`;
  if (!row) return err("Пользователь не найден", 404);
  if (row.role === "owner") return err("Владелец не может удалить свой аккаунт", 403);

  // Помечаем аккаунт как удалённый
  await sql`UPDATE users SET status = 'deleted', updated_at = NOW() WHERE id = ${user.sub}`;

  // Удаляем все refresh-токены (разлогин)
  await sql`DELETE FROM refresh_tokens WHERE user_id = ${user.sub}`;

  const res = ok({ ok: true, message: "Аккаунт удалён" });
  return withCookies(res, clearCookies());
}

export async function handleAuthMe(req: Request): Promise<Response> {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;

  const [row] = await sql`
    SELECT id, email, first_name, last_name, avatar_url, role, status, bio, created_at
    FROM users WHERE id = ${user.sub} LIMIT 1
  `;
  if (!row) return err("Пользователь не найден", 404);

  return ok({
    id: row.id,
    email: row.email,
    firstName: row.firstName,
    lastName: row.lastName,
    avatarUrl: row.avatarUrl,
    role: row.role,
    bio: row.bio,
    createdAt: row.createdAt,
  });
}
