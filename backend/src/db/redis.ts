import { Redis } from "ioredis";

const REDIS_URL = process.env["REDIS_URL"];
if (!REDIS_URL) throw new Error("REDIS_URL is required");

export const redis = new Redis(REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 3,
  retryStrategy: (times) => Math.min(times * 50, 2000),
});

redis.on("error", (err) => console.error("Redis error:", err));

export async function checkRedisConnection(): Promise<void> {
  await redis.connect();
  await redis.ping();
  console.log("✅ Redis connected");
}

// Helpers

export const ONLINE_USERS_KEY = "online:users";
export const TYPING_PREFIX = "typing:";
export const SESSION_PREFIX = "session:";

export async function setUserOnline(userId: string): Promise<void> {
  await redis.sadd(ONLINE_USERS_KEY, userId);
  await redis.expire(ONLINE_USERS_KEY, 86400);
}

export async function setUserOffline(userId: string): Promise<void> {
  await redis.srem(ONLINE_USERS_KEY, userId);
}

export async function getOnlineUsers(): Promise<string[]> {
  return redis.smembers(ONLINE_USERS_KEY);
}

export async function setTyping(userId: string, chatId: string): Promise<void> {
  await redis.setex(`${TYPING_PREFIX}${chatId}:${userId}`, 5, "1");
}

export async function clearTyping(userId: string, chatId: string): Promise<void> {
  await redis.del(`${TYPING_PREFIX}${chatId}:${userId}`);
}
