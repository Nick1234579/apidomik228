import { apiClient } from './client';
import type { User } from './auth';

export interface MessageReaction {
  emoji: string;
  count: number;
  hasMyReaction: boolean;
}

export interface Message {
  id: string;
  chatId: string;
  senderId: string;
  content: string;
  type: 'text' | 'image' | 'system';
  imageUrl?: string | null;
  replyToId: string | null;
  replyTo?: Message | null;
  sender: User;
  pinned: boolean;
  isDeleted?: boolean;
  reactions?: MessageReaction[];
  isEdited?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SendMessagePayload {
  chatId: string;
  content: string;
  type?: 'text' | 'image';
  replyToId?: string | null;
}

export interface MessagesResponse {
  messages: Message[];
  hasMore: boolean;
}

// Raw shape from the backend (flat fields)
export interface RawMessage {
  id: string;
  chatId: string;
  senderId: string | null;
  type: 'text' | 'image' | 'system';
  content: string | null;
  imageUrl: string | null;
  replyToId: string | null;
  isDeleted: boolean;
  createdAt: string;
  updatedAt?: string;
  senderFirstName: string | null;
  senderLastName: string | null;
  senderAvatarUrl: string | null;
  senderRole: string | null;
  replyContent: string | null;
  replySenderFirstName: string | null;
  reactions?: { emoji: string; count: number; hasMyReaction: boolean }[];
  pinned?: boolean;
}

export function normalizeMessage(r: RawMessage): Message {
  return {
    id: r.id,
    chatId: r.chatId,
    senderId: r.senderId ?? '',
    type: r.type,
    content: r.content ?? '',
    imageUrl: r.imageUrl,
    replyToId: r.replyToId,
    isDeleted: r.isDeleted,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt ?? r.createdAt,
    pinned: r.pinned ?? false,
    reactions: r.reactions ?? [],
    isEdited: !!r.updatedAt && r.updatedAt !== r.createdAt,
    sender: {
      id: r.senderId ?? '',
      firstName: r.senderFirstName ?? '',
      lastName: r.senderLastName ?? '',
      avatarUrl: r.senderAvatarUrl ?? null,
      role: (r.senderRole as any) ?? 'member',
      email: '',
      bio: null,
      status: 'active' as const,
      createdAt: '',
    },
    replyTo: r.replyToId
      ? {
          id: r.replyToId,
          chatId: r.chatId,
          senderId: '',
          type: r.replyContent?.startsWith('http') ? 'image' : 'text',
          content: r.replyContent ?? '',
          imageUrl: r.replyContent?.startsWith('http') ? r.replyContent : null,
          replyToId: null,
          isDeleted: false,
          createdAt: r.createdAt,
          updatedAt: r.createdAt,
          pinned: false,
          reactions: [],
          sender: {
            id: '',
            firstName: r.replySenderFirstName ?? '',
            lastName: '',
            avatarUrl: null,
            role: 'member' as const,
            email: '',
            bio: null,
            status: 'active' as const,
            createdAt: '',
          },
        }
      : null,
  };
}

export async function getMessages(
  chatId: string,
  limit = 50,
  before?: string
): Promise<MessagesResponse> {
  const params: Record<string, string | number> = { chatId, limit };
  if (before) params.before = before;
  const res = await apiClient.get<{ ok: boolean; data: RawMessage[] }>('/api/messages', {
    params,
  });
  const raw = res.data.data ?? [];
  return {
    messages: raw.map(normalizeMessage),
    hasMore: raw.length === limit,
  };
}

export async function sendMessage(payload: SendMessagePayload): Promise<Message> {
  // Убираем null поля — бэкенд принимает undefined (optional), но не null
  const body: Record<string, unknown> = {
    chatId: payload.chatId,
    content: payload.content,
    type: payload.type ?? 'text',
  };
  if (payload.replyToId) body.replyToId = payload.replyToId;
  const res = await apiClient.post<{ ok: boolean; data: RawMessage }>('/api/messages', body);
  return normalizeMessage(res.data.data);
}

export async function uploadImage(uri: string): Promise<string> {
  const formData = new FormData();
  const filename = uri.split('/').pop() ?? 'image.jpg';
  const ext = filename.split('.').pop()?.toLowerCase() ?? 'jpg';
  const mimeType = ext === 'png' ? 'image/png' : 'image/jpeg';

  formData.append('file', {
    uri,
    name: filename,
    type: mimeType,
  } as unknown as Blob);

  const res = await apiClient.post<{ ok: boolean; data: { url: string } }>(
    '/api/messages/upload',
    formData,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
    }
  );
  return res.data.data.url;
}

export async function deleteMessage(messageId: string): Promise<void> {
  await apiClient.delete(`/api/messages/${messageId}`);
}

export async function pinMessage(messageId: string): Promise<void> {
  await apiClient.post(`/api/messages/${messageId}/pin`);
}

export async function unpinMessage(messageId: string): Promise<void> {
  await apiClient.post(`/api/messages/${messageId}/unpin`);
}

export async function getPinnedMessage(chatId: string): Promise<Message | null> {
  try {
    const res = await apiClient.get<{ ok: boolean; data: any }>('/api/messages/pinned', {
      params: { chatId },
    });
    const raw = res.data.data;
    // Backend returns an array of pinned messages
    const item = Array.isArray(raw) ? raw[0] : raw;
    if (!item) return null;
    return {
      id: item.id,
      chatId: item.chatId ?? item.chat_id ?? chatId,
      senderId: item.senderId ?? item.sender_id ?? '',
      content: item.content ?? '',
      type: item.type ?? 'text',
      imageUrl: item.imageUrl ?? item.image_url ?? null,
      replyToId: item.replyToId ?? item.reply_to_id ?? null,
      replyTo: null,
      sender: {
        id: item.senderId ?? item.sender_id ?? '',
        firstName: item.senderFirstName ?? item.sender_first_name ?? '',
        lastName: item.senderLastName ?? item.sender_last_name ?? '',
        avatarUrl: item.senderAvatarUrl ?? item.sender_avatar_url ?? null,
        email: '',
        role: 'member',
        bio: null,
        status: 'active',
        createdAt: '',
      },
      pinned: true,
      reactions: [],
      isEdited: false,
      createdAt: item.createdAt ?? item.created_at ?? '',
      updatedAt: item.updatedAt ?? item.updated_at ?? item.createdAt ?? item.created_at ?? '',
    };
  } catch {
    return null;
  }
}

export async function searchMessages(query: string, chatId?: string): Promise<Message[]> {
  const params: Record<string, string> = { q: query };
  if (chatId) params.chatId = chatId;
  const res = await apiClient.get<{ ok: boolean; data: Message[] }>('/api/messages/search', {
    params,
  });
  return res.data.data;
}

export async function markRead(chatId: string): Promise<void> {
  await apiClient.post('/api/messages/read', { chatId });
}

export async function getReadStatus(chatId: string): Promise<Record<string, string>> {
  const res = await apiClient.get<{ ok: boolean; data: Record<string, string> }>('/api/messages/read-status', {
    params: { chatId },
  });
  return res.data.data ?? {};
}

export async function editMessage(id: string, content: string): Promise<Message> {
  const res = await apiClient.patch<{ ok: boolean; data: Message }>(`/api/messages/${id}`, { content });
  return res.data.data;
}

export async function reactToMessage(messageId: string, emoji: string): Promise<MessageReaction[]> {
  const res = await apiClient.post<{ ok: boolean; data: MessageReaction[] }>(
    `/api/messages/${messageId}/react`,
    { emoji }
  );
  return res.data.data ?? [];
}

export async function uploadImageFromBlob(blob: Blob, filename: string): Promise<string> {
  const formData = new FormData();
  formData.append('file', blob, filename);
  const res = await apiClient.post<{ ok: boolean; data: { url: string } }>(
    '/api/messages/upload',
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  );
  return res.data.data.url;
}
