import { extractToken, verifyAccessToken, type JwtPayload } from "./auth";
import type { UserRole } from "@/schemas";
import { err } from "@/utils/response";
import { canonicalUserId, isUserActive } from "@/db/userStatus";

export type AuthedRequest = Request & { user: JwtPayload };

// Проверка JWT и добавление user в request
export async function requireAuth(req: Request): Promise<JwtPayload | Response> {
  const token = extractToken(req);
  if (!token) return err("Не авторизован", 401);

  let payload: JwtPayload;
  try {
    payload = await verifyAccessToken(token);
  } catch {
    return err("Токен недействителен", 401);
  }

  payload = { ...payload, sub: canonicalUserId(payload.sub) };

  if (!(await isUserActive(payload.sub))) {
    return err("Аккаунт заблокирован", 403);
  }

  return payload;
}

// Проверка роли
export function requireRole(
  user: JwtPayload,
  ...roles: UserRole[]
): Response | null {
  if (!roles.includes(user.role)) {
    return err("Недостаточно прав", 403);
  }
  return null;
}

// Проверка что может модерировать (owner или moderator)
export function requireModerator(user: JwtPayload): Response | null {
  return requireRole(user, "owner", "moderator");
}

export function requireOwner(user: JwtPayload): Response | null {
  return requireRole(user, "owner");
}
