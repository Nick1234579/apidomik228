import { apiClient } from './client';
import type { User } from './auth';
import type { Message } from './messages';

export interface Chat {
  id: string;
  type: 'direct' | 'group';
  name: string | null;
  lastMessage: Message | null;
  unreadCount: number;
  participants: User[];
  createdAt: string;
}

// Raw shape that the backend actually returns
interface RawChat {
  chatId: string;
  userId: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  role: string;
  lastMessage: string | null;
  lastAt: string | null;
}

export async function getChats(): Promise<Chat[]> {
  const res = await apiClient.get<{ ok: boolean; data: RawChat[] }>('/api/chats');
  const raw = res.data.data ?? [];
  return raw.map((r) => ({
    id: r.chatId,
    type: 'direct' as const,
    name: `${r.firstName} ${r.lastName}`,
    createdAt: r.lastAt ?? new Date().toISOString(),
    unreadCount: 0,
    lastMessage: r.lastMessage
      ? {
          id: '',
          chatId: r.chatId,
          senderId: null,
          type: 'text' as const,
          content: r.lastMessage,
          imageUrl: null,
          replyToId: null,
          isDeleted: false,
          createdAt: r.lastAt ?? new Date().toISOString(),
          sender: null,
          replyTo: null,
        }
      : null,
    participants: [
      {
        id: r.userId,
        firstName: r.firstName,
        lastName: r.lastName,
        avatarUrl: r.avatarUrl,
        role: r.role as any,
        email: '',
        bio: null,
        status: 'active' as const,
        createdAt: '',
      },
    ],
  }));
}

export async function getOrCreateDirect(userId: string): Promise<{ id: string }> {
  const res = await apiClient.get<{ ok: boolean; data: { chatId: string } }>(
    `/api/users/direct/${userId}`
  );
  // Backend returns { chatId }, normalise to { id }
  return { id: res.data.data.chatId };
}
