import { jwtVerify, SignJWT } from "jose";
import type { UserRole } from "@/schemas";

const isProd = process.env["NODE_ENV"] === "production";

if (isProd && (!process.env["JWT_SECRET"] || !process.env["JWT_REFRESH_SECRET"])) {
  throw new Error("JWT_SECRET and JWT_REFRESH_SECRET must be set in production!");
}

const JWT_SECRET = new TextEncoder().encode(
  process.env["JWT_SECRET"] ?? "dev_secret_change_me"
);
const JWT_REFRESH_SECRET = new TextEncoder().encode(
  process.env["JWT_REFRESH_SECRET"] ?? "dev_refresh_secret_change_me"
);

const ACCESS_TTL = "15m";
const REFRESH_TTL = "30d";

export interface JwtPayload {
  sub: string;    // userId
  role: UserRole;
  iat?: number;
  exp?: number;
}

export async function signAccessToken(payload: JwtPayload): Promise<string> {
  return new SignJWT({ role: payload.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(ACCESS_TTL)
    .sign(JWT_SECRET);
}

export async function signRefreshToken(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(REFRESH_TTL)
    .sign(JWT_REFRESH_SECRET);
}

export async function verifyAccessToken(token: string): Promise<JwtPayload> {
  const { payload } = await jwtVerify(token, JWT_SECRET);
  return {
    sub: payload.sub as string,
    role: payload["role"] as UserRole,
    iat: payload.iat,
    exp: payload.exp,
  };
}

export async function verifyRefreshToken(token: string): Promise<string> {
  const { payload } = await jwtVerify(token, JWT_REFRESH_SECRET);
  return payload.sub as string;
}

// Извлечь токен из cookies или Authorization заголовка
export function extractToken(req: Request): string | null {
  // Cookie
  const cookieHeader = req.headers.get("cookie") ?? "";
  const match = cookieHeader.match(/access_token=([^;]+)/);
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }

  // Bearer
  const auth = req.headers.get("authorization") ?? "";
  if (auth.startsWith("Bearer ")) return auth.slice(7);

  return null;
}

export function extractRefreshToken(req: Request): string | null {
  // 1. Cookie (веб)
  const cookieHeader = req.headers.get("cookie") ?? "";
  const match = cookieHeader.match(/refresh_token=([^;]+)/);
  if (match?.[1]) return match[1];

  // 2. Заголовок X-Refresh-Token (мобильное приложение)
  const headerToken = req.headers.get("x-refresh-token");
  if (headerToken) return headerToken;

  return null;
}

export function setCookies(
  accessToken: string,
  refreshToken: string,
  isProd = process.env["NODE_ENV"] === "production"
): string[] {
  const secure = isProd ? "; Secure" : "";
  return [
    `access_token=${accessToken}; HttpOnly${secure}; SameSite=Strict; Path=/; Max-Age=900`,
    `refresh_token=${refreshToken}; HttpOnly${secure}; SameSite=Strict; Path=/api/auth; Max-Age=2592000`,
  ];
}

export function clearCookies(): string[] {
  return [
    "access_token=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
    "refresh_token=; HttpOnly; SameSite=Strict; Path=/api/auth; Max-Age=0",
  ];
}
