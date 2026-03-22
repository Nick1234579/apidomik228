import { sql } from "@/db/client";

/** Единый вид UUID для Map/WebSocket и сравнения с телом запроса (регистр может отличаться). */
export function canonicalUserId(userId: string): string {
  return userId.trim().toLowerCase();
}

export async function isUserActive(userId: string): Promise<boolean> {
  const id = canonicalUserId(userId);
  const [row] = await sql`
    SELECT status FROM users WHERE id = ${id} LIMIT 1
  `;
  return row?.status === "active";
}
