import { apiClient } from './client';
import type { User } from './auth';
import type { Message } from './messages';

export interface Chat {
  id: string;
  type: 'direct' | 'group';
  name: string | null;
  avatarUrl: string | null;
  lastMessage: Message | null;
  unreadCount: number;
  participants: User[];
  createdAt: string;
}

// Raw shape that the backend actually returns (SidebarChat from web types)
interface RawChat {
  chatId: string;
  kind: 'direct' | 'group';
  userId: string | null;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  role: string | null;
  groupName: string | null;
  memberCount: number;
  lastMessage: string | null;
  lastAt: string | null;
}

export async function getChats(): Promise<Chat[]> {
  const res = await apiClient.get<{ ok: boolean; data: RawChat[] }>('/api/chats');
  const raw = res.data.data ?? [];
  return raw.map((r) => ({
    id: r.chatId,
    type: r.kind ?? 'direct',
    name: r.kind === 'group'
      ? (r.groupName ?? 'Группа')
      : `${r.firstName ?? ''} ${r.lastName ?? ''}`.trim() || 'Чат',
    avatarUrl: r.avatarUrl ?? null,
    createdAt: r.lastAt ?? new Date().toISOString(),
    unreadCount: 0,
    lastMessage: r.lastMessage
      ? {
          id: '',
          chatId: r.chatId,
          senderId: null,
          type: (r.lastMessage.startsWith('http') ? 'image' : 'text') as 'text' | 'image',
          content: r.lastMessage,
          imageUrl: r.lastMessage.startsWith('http') ? r.lastMessage : null,
          replyToId: null,
          isDeleted: false,
          createdAt: r.lastAt ?? new Date().toISOString(),
          sender: null,
          replyTo: null,
        }
      : null,
    participants: r.userId
      ? [
          {
            id: r.userId,
            firstName: r.firstName ?? '',
            lastName: r.lastName ?? '',
            avatarUrl: r.avatarUrl,
            role: (r.role as any) ?? 'member',
            email: '',
            bio: null,
            status: 'active' as const,
            createdAt: '',
          },
        ]
      : [],
  }));
}

export async function getOrCreateDirect(userId: string): Promise<{ id: string }> {
  const res = await apiClient.get<{ ok: boolean; data: { chatId: string } }>(
    `/api/users/direct/${userId}`
  );
  return { id: res.data.data.chatId };
}

// ===== Group Chat API =====

export async function createGroup(name: string, memberIds: string[]): Promise<{ chatId: string }> {
  const res = await apiClient.post<{ ok: boolean; data: { chatId: string } }>('/api/chats', {
    name,
    memberIds,
  });
  return res.data.data;
}

export async function deleteGroup(chatId: string): Promise<void> {
  await apiClient.delete(`/api/chats/${chatId}`);
}

export async function leaveChat(chatId: string): Promise<void> {
  await apiClient.delete(`/api/chats/${chatId}/leave`);
}

export interface GroupMember {
  id: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  role: string;
}

export async function getGroupMembers(chatId: string): Promise<GroupMember[]> {
  const res = await apiClient.get<{ ok: boolean; data: GroupMember[] }>(
    `/api/chats/${chatId}/members`
  );
  return res.data.data;
}

export async function removeGroupMember(chatId: string, userId: string): Promise<void> {
  await apiClient.delete(`/api/chats/${chatId}/members/${userId}`);
}

export async function inviteToGroup(chatId: string, userIds: string[]): Promise<void> {
  await apiClient.post(`/api/chats/${chatId}/invite`, { userIds });
}

export async function uploadGroupAvatar(chatId: string, uri: string): Promise<string> {
  const formData = new FormData();
  const filename = uri.split('/').pop() ?? 'avatar.jpg';
  const ext = filename.split('.').pop()?.toLowerCase() ?? 'jpg';
  const mimeType = ext === 'png' ? 'image/png' : 'image/jpeg';
  formData.append('file', {
    uri,
    name: filename,
    type: mimeType,
  } as unknown as Blob);
  const res = await apiClient.post<{ ok: boolean; data: { avatarUrl: string } }>(
    `/api/chats/${chatId}/avatar`,
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  );
  return res.data.data.avatarUrl;
}

/** Параметры для экрана «DMChat» из строки списка чатов — шапка с аватаром сразу, до getUserById */
export function dmScreenParamsFromChat(chat: Chat, currentUserId: string | undefined) {
  const peer = chat.participants.find((p) => p.id !== currentUserId) ?? chat.participants[0];
  const userName =
    (chat.name && chat.name.trim()) ||
    [peer?.firstName, peer?.lastName].filter(Boolean).join(' ').trim() ||
    'Чат';
  return {
    chatId: chat.id,
    userId: peer?.id ?? '',
    userName,
    peerAvatarUrl: peer?.avatarUrl ?? chat.avatarUrl ?? null,
    peerFirstName: peer?.firstName,
    peerLastName: peer?.lastName,
  };
}

export function groupCustomScreenParamsFromChat(chat: Chat) {
  return {
    chatId: chat.id,
    groupName: chat.name ?? 'Группа',
    groupAvatarUrl: chat.avatarUrl ?? null,
  };
}
