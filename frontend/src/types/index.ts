export type UserRole = "owner" | "moderator" | "member";
export type UserStatus = "active" | "banned" | "deleted";
export type MessageType = "text" | "image" | "system";
export type ChatType = "group" | "direct";

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  role: UserRole;
  status: UserStatus;
  bio: string | null;
  createdAt: string;
}

export interface UserPublic {
  id: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  role: UserRole;
  status: UserStatus;
  bio: string | null;
  createdAt: string;
}

export interface Reaction {
  emoji: string;
  count: number;
  hasMyReaction: boolean;
}

export interface Message {
  id: string;
  chatId: string;
  senderId: string | null;
  type: MessageType;
  content: string | null;
  imageUrl: string | null;
  replyToId: string | null;
  isDeleted: boolean;
  createdAt: string;
  updatedAt?: string;
  senderFirstName: string | null;
  senderLastName: string | null;
  senderAvatarUrl: string | null;
  senderRole: UserRole | null;
  replyContent: string | null;
  replySenderFirstName: string | null;
  reactions?: Reaction[];
}

export interface Chat {
  id: string;
  type: ChatType;
  name: string | null;
  createdAt: string;
  lastMessage?: Message | null;
  unreadCount?: number;
}

// Элемент списка чатов из GET /api/chats (сайдбар)
export interface SidebarChat {
  chatId: string;
  kind: "direct" | "group";
  userId: string | null;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  role: UserRole | null;
  groupName: string | null;
  memberCount: number;
  lastMessage: string | null;
  lastAt: string | null;
}

// WebSocket event types
export type WsEvent =
  | { type: "ping" }
  | { type: "pong" }
  | { type: "message:new"; payload: Message }
  | { type: "message:deleted"; payload: { messageId: string; chatId: string } }
  | { type: "user:joined"; payload: UserPublic }
  | { type: "user:left"; payload: { userId: string } }
  | { type: "user:banned"; payload: { userId: string } }
  | { type: "typing:start"; payload: { userId: string; chatId: string } }
  | { type: "typing:stop"; payload: { userId: string; chatId: string } }
  | { type: "error"; payload: { code: string; message: string } }
  | { type: "reaction:update"; payload: { messageId: string; reactions: Reaction[] } }
  | { type: "message:edit"; payload: { id: string; chatId: string; content: string; updatedAt: string } };

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: "Владелец",
  moderator: "Модератор",
  member: "Участник",
};

export const ROLE_EMOJI: Record<UserRole, string> = {
  owner: "👑",
  moderator: "🛡️",
  member: "🐝",
};

export const GROUP_CHAT_ID = "00000000-0000-0000-0000-000000000001";
