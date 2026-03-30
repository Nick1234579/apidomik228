export function json<T>(data: T, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function ok<T>(data: T): Response {
  return json({ ok: true, data });
}

export function err(message: string, status = 400, code?: string): Response {
  return json({ ok: false, error: { message, code } }, status);
}

export function withCookies(res: Response, cookies: string[]): Response {
  const headers = new Headers(res.headers);
  for (const cookie of cookies) {
    headers.append("Set-Cookie", cookie);
  }
  return new Response(res.body, { status: res.status, headers });
}

export function cors(origin = "*"): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,PATCH,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
  };
}

/** CORS для дев-серверов Vite (5173/5174) и значения FRONTEND_URL. */
export function corsForRequest(req: Request): Record<string, string> {
  const envOrigin = process.env["FRONTEND_URL"] ?? "http://localhost:5173";
  const origin = req.headers.get("origin");
  const wwwOrigin = envOrigin.includes("://www.")
    ? envOrigin.replace("://www.", "://")
    : envOrigin.replace("://", "://www.");
  const allow = new Set([
    envOrigin,
    wwwOrigin,
    "http://localhost",
    "http://localhost:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    "http://192.168.0.10",
  ]);
  if (origin && allow.has(origin)) return cors(origin);
  return cors(envOrigin);
}
