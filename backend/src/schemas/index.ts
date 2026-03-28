import { z } from "zod";

// ===== ENUMS =====

export const UserRoleSchema = z.enum(["owner", "moderator", "member"]);
export const UserStatusSchema = z.enum(["active", "banned", "deleted"]);
export const MessageTypeSchema = z.enum(["text", "image", "system"]);
export const ChatTypeSchema = z.enum(["group", "direct"]);

export type UserRole = z.infer<typeof UserRoleSchema>;
export type UserStatus = z.infer<typeof UserStatusSchema>;
export type MessageType = z.infer<typeof MessageTypeSchema>;
export type ChatType = z.infer<typeof ChatTypeSchema>;

// ===== USER =====

export const UserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  firstName: z.string().min(1).max(50),
  lastName: z.string().min(1).max(50),
  avatarUrl: z.string().url().nullable(),
  role: UserRoleSchema,
  status: UserStatusSchema,
  bio: z.string().max(500).nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export const UserPublicSchema = UserSchema.omit({ updatedAt: true });

export type User = z.infer<typeof UserSchema>;
export type UserPublic = z.infer<typeof UserPublicSchema>;

// ===== AUTH =====

export const RegisterBodySchema = z.object({
  email: z.string().email("Некорректный email"),
  password: z
    .string()
    .min(8, "Минимум 8 символов")
    .max(100, "Максимум 100 символов"),
  firstName: z.string().min(1, "Введите имя").max(50),
  lastName: z.string().min(1, "Введите фамилию").max(50),
});

export const LoginBodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export type RegisterBody = z.infer<typeof RegisterBodySchema>;
export type LoginBody = z.infer<typeof LoginBodySchema>;

// ===== MESSAGE =====

export const MessageSchema = z.object({
  id: z.string().uuid(),
  chatId: z.string().uuid(),
  senderId: z.string().uuid().nullable(),
  type: MessageTypeSchema,
  content: z.string().nullable(),
  imageUrl: z.string().url().nullable(),
  replyToId: z.string().uuid().nullable(),
  isDeleted: z.boolean(),
  createdAt: z.coerce.date(),
  // Joined from users
  senderFirstName: z.string().nullable(),
  senderLastName: z.string().nullable(),
  senderAvatarUrl: z.string().url().nullable(),
  senderRole: UserRoleSchema.nullable(),
  // Reply preview
  replyContent: z.string().nullable(),
  replySenderFirstName: z.string().nullable(),
});

export type Message = z.infer<typeof MessageSchema>;

export const SendMessageBodySchema = z.object({
  chatId: z.string().uuid(),
  content: z.string().min(1).max(4000).optional(),
  replyToId: z.string().uuid().nullish(),
  type: z.enum(["text", "image"]).default("text"),
});

export type SendMessageBody = z.infer<typeof SendMessageBodySchema>;

// ===== CHAT =====

export const ChatSchema = z.object({
  id: z.string().uuid(),
  type: ChatTypeSchema,
  name: z.string().nullable(),
  createdAt: z.coerce.date(),
  lastMessage: MessageSchema.nullable().optional(),
  unreadCount: z.number().int().optional(),
});

export type Chat = z.infer<typeof ChatSchema>;

// ===== WEBSOCKET EVENTS =====

export const WsMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ping") }),
  z.object({ type: z.literal("pong") }),
  z.object({
    type: z.literal("message:new"),
    payload: MessageSchema,
  }),
  z.object({
    type: z.literal("message:deleted"),
    payload: z.object({
      messageId: z.string().uuid(),
      chatId: z.string().uuid(),
    }),
  }),
  z.object({
    type: z.literal("user:joined"),
    payload: UserPublicSchema,
  }),
  z.object({
    type: z.literal("user:left"),
    payload: z.object({ userId: z.string().uuid() }),
  }),
  z.object({
    type: z.literal("user:banned"),
    payload: z.object({ userId: z.string().uuid() }),
  }),
  z.object({
    type: z.literal("typing:start"),
    payload: z.object({
      userId: z.string().uuid(),
      chatId: z.string().uuid(),
    }),
  }),
  z.object({
    type: z.literal("typing:stop"),
    payload: z.object({
      userId: z.string().uuid(),
      chatId: z.string().uuid(),
    }),
  }),
  z.object({
    type: z.literal("error"),
    payload: z.object({ code: z.string(), message: z.string() }),
  }),
  z.object({
    type: z.literal("reaction:update"),
    payload: z.object({
      messageId: z.string().uuid(),
      reactions: z.array(z.object({
        emoji: z.string(),
        count: z.number().int(),
        hasMyReaction: z.boolean(),
      })),
    }),
  }),
  z.object({
    type: z.literal("message:read"),
    payload: z.object({
      chatId: z.string().uuid(),
      userId: z.string().uuid(),
      lastReadAt: z.string(),
    }),
  }),
]);

export type WsMessage = z.infer<typeof WsMessageSchema>;

// ===== PAGINATION =====

export const PaginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  before: z.string().uuid().optional(),
  after: z.string().uuid().optional(),
});

export type Pagination = z.infer<typeof PaginationSchema>;

// ===== PUSH =====

export const PushSubscriptionBodySchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string(),
    auth: z.string(),
  }),
});

export type PushSubscriptionBody = z.infer<typeof PushSubscriptionBodySchema>;

// ===== MODERATION =====

export const BanUserBodySchema = z.object({
  userId: z.string().uuid(),
  reason: z.string().max(500).optional(),
});

export const UpdateRoleBodySchema = z.object({
  userId: z.string().uuid(),
  role: UserRoleSchema,
});

export type BanUserBody = z.infer<typeof BanUserBodySchema>;
export type UpdateRoleBody = z.infer<typeof UpdateRoleBodySchema>;

// ===== REPORT =====

export const ReportBodySchema = z.object({
  reportedUserId: z.string().uuid(),
  messageId: z.string().uuid().optional(),
  reason: z.string().min(1, "Укажите причину").max(500),
});

export type ReportBody = z.infer<typeof ReportBodySchema>;
