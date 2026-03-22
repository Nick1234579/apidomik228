const BASE_URL = import.meta.env["VITE_API_URL"] ?? "/api";

interface ApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: { message: string; code?: string };
}

class ApiError extends Error {
  constructor(
    public message: string,
    public status: number,
    public code?: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init.headers },
    ...init,
  });

  // Пробуем обновить токен при 401
  if (res.status === 401 && path !== "/auth/refresh" && path !== "/auth/login") {
    const refreshed = await tryRefresh();
    if (refreshed) {
      // Повторяем запрос
      const retry = await fetch(`${BASE_URL}${path}`, {
        credentials: "include",
        headers: { "Content-Type": "application/json", ...init.headers },
        ...init,
      });
      return parseResponse<T>(retry);
    }
    // Редирект на логин только если не на странице логина/регистрации
    if (!window.location.pathname.startsWith("/login") && !window.location.pathname.startsWith("/register")) {
      window.location.href = "/login";
    }
    throw new ApiError("Не авторизован", 401);
  }

  if (res.status === 403) {
    const raw = await res.clone().text();
    let msg = "";
    if (raw.trim()) {
      try {
        const parsed = JSON.parse(raw) as ApiResponse<unknown>;
        msg = parsed?.error?.message ?? "";
      } catch {
        // не JSON — разберёт parseResponse
      }
    }
    if (
      msg.includes("Аккаунт заблокирован") ||
      msg === "Пользователь недоступен"
    ) {
      const { useAuthStore } = await import("@/stores/authStore");
      useAuthStore.getState().logout();
      if (!window.location.pathname.startsWith("/login") && !window.location.pathname.startsWith("/register")) {
        window.location.assign("/login");
      }
    }
  }

  return parseResponse<T>(res);
}

async function parseResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  const trimmed = text.trim();

  if (!trimmed) {
    if (!res.ok) {
      const hint =
        res.status === 502 || res.status === 503 || res.status === 0
          ? "Бэкенд не отвечает. Запусти сервер на порту 3000 (и Docker с Postgres/Redis)."
          : `Пустой ответ (${res.status})`;
      throw new ApiError(hint, res.status);
    }
    throw new ApiError("Пустой ответ сервера", res.status);
  }

  let body: ApiResponse<T>;
  try {
    body = JSON.parse(trimmed) as ApiResponse<T>;
  } catch {
    throw new ApiError(
      "Сервер вернул не JSON (часто HTML или обрыв). Проверь, что API на :3000 запущен и Vite проксирует /api.",
      res.status
    );
  }

  if (!body.ok || !res.ok) {
    throw new ApiError(
      body.error?.message ?? "Ошибка сервера",
      res.status,
      body.error?.code
    );
  }
  return body.data as T;
}

async function tryRefresh(): Promise<boolean> {
  try {
    const res = await fetch(`${BASE_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    if (!res.ok) return false;
    const body = await res.json();
    return body?.ok === true;
  } catch {
    return false;
  }
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: JSON.stringify(body) }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  delete: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "DELETE", body: body ? JSON.stringify(body) : undefined }),
  upload: <T>(path: string, formData: FormData) =>
    request<T>(path, {
      method: "POST",
      body: formData,
      headers: {}, // убираем Content-Type чтобы браузер поставил multipart boundary
    }),
};

export { ApiError };
