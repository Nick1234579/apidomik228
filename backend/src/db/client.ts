import postgres from "postgres";

const DATABASE_URL = process.env["DATABASE_URL"];
if (!DATABASE_URL) throw new Error("DATABASE_URL is required");

export const sql = postgres(DATABASE_URL, {
  max: 10,
  idle_timeout: 20,
  connect_timeout: 30,
  transform: postgres.camel, // snake_case → camelCase автоматически
});

export async function checkDbConnection(): Promise<void> {
  await sql`SELECT 1`;
  console.log("✅ PostgreSQL connected");
}
