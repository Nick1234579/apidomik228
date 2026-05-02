import { create } from 'zustand';
import { AppState } from 'react-native';
import { QueryClient } from '@tanstack/react-query';
import type { Message, MessageReaction, RawMessage } from '../api/messages';
import { normalizeMessage } from '../api/messages';
import { playNotificationSound } from '../utils/notificationSound';

let _queryClient: QueryClient | null = null;
export function setQueryClient(qc: QueryClient) {
  _queryClient = qc;
}

function dedupeMessagesById(msgs: Message[]): Message[] {
  const seen = new Set<string>();
  const out: Message[] = [];
  for (const m of msgs) {
    if (!m?.id || seen.has(m.id)) continue;
    seen.add(m.id);
    out.push(m);
  }
  return out;
}

interface TypingUser {
  userId: string;
  chatId: string;
  expiresAt: number;
}

export interface WsEvent {
  type: string;
  payload?: any;
}

// readReceipts[chatId][userId] = lastReadAt ISO string
type ReadReceipts = Record<string, Record<string, string>>;

interface ChatState {
  messages: Record<string, Message[]>;
  typingUsers: TypingUser[];
  readReceipts: ReadReceipts;

  setMessages: (chatId: string, msgs: Message[]) => void;
  prependMessages: (chatId: string, msgs: Message[]) => void;
  addMessage: (msg: Message) => void;
  deleteMessage: (messageId: string, chatId: string) => void;
  updateMessage: (messageId: string, chatId: string, patch: Partial<Message>) => void;
  updateReactions: (messageId: string, reactions: MessageReaction[]) => void;
  setReadReceipts: (chatId: string, receipts: Record<string, string>) => void;
  updateReadReceipt: (chatId: string, userId: string, lastReadAt: string) => void;
  handleWsEvent: (event: WsEvent) => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  messages: {},
  typingUsers: [],
  readReceipts: {},

  setMessages: (chatId, msgs) =>
    set((s) => ({ messages: { ...s.messages, [chatId]: dedupeMessagesById(msgs) } })),

  prependMessages: (chatId, msgs) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [chatId]: dedupeMessagesById([...msgs, ...(s.messages[chatId] ?? [])]),
      },
    })),

  addMessage: (msg) =>
    set((s) => {
      const existing = s.messages[msg.chatId] ?? [];
      if (existing.some((m) => m.id === msg.id)) return s;
      return {
        messages: {
          ...s.messages,
          [msg.chatId]: dedupeMessagesById([...existing, msg]),
        },
      };
    }),

  deleteMessage: (messageId, chatId) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [chatId]: (s.messages[chatId] ?? []).filter((m) => m.id !== messageId),
      },
    })),

  updateMessage: (messageId, chatId, patch) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [chatId]: (s.messages[chatId] ?? []).map((m) =>
          m.id === messageId ? { ...m, ...patch } : m
        ),
      },
    })),

  updateReactions: (messageId, reactions) =>
    set((s) => {
      const updated: Record<string, Message[]> = {};
      for (const [chatId, msgs] of Object.entries(s.messages)) {
        updated[chatId] = msgs.map((m) =>
          m.id === messageId ? { ...m, reactions } : m
        );
      }
      return { messages: updated };
    }),

  setReadReceipts: (chatId, receipts) =>
    set((s) => ({
      readReceipts: { ...s.readReceipts, [chatId]: receipts },
    })),

  updateReadReceipt: (chatId, userId, lastReadAt) =>
    set((s) => ({
      readReceipts: {
        ...s.readReceipts,
        [chatId]: { ...(s.readReceipts[chatId] ?? {}), [userId]: lastReadAt },
      },
    })),

  handleWsEvent: (event) => {
    const { addMessage, deleteMessage, updateMessage, updateReactions, updateReadReceipt } = get();

    switch (event.type) {
      case 'message:new': {
        const raw = event.payload as RawMessage;
        const msg = normalizeMessage(raw);
        addMessage(msg);
        if (_queryClient) {
          _queryClient.invalidateQueries({ queryKey: ['chats'] });
          _queryClient.invalidateQueries({ queryKey: ['unread'] });
        }
        if (AppState.currentState === 'active' && msg.senderId) {
          playNotificationSound();
        }
        break;
      }
      case 'message:deleted': {
        const { messageId, chatId } = event.payload as { messageId: string; chatId: string };
        deleteMessage(messageId, chatId);
        if (_queryClient) {
          _queryClient.invalidateQueries({ queryKey: ['chats'] });
        }
        break;
      }
      case 'message:edit': {
        const p = event.payload as { id: string; chatId: string; content: string; updatedAt: string };
        updateMessage(p.id, p.chatId, {
          content: p.content,
          updatedAt: p.updatedAt,
          isEdited: true,
        });
        break;
      }
      case 'reaction:update': {
        const p = event.payload as { messageId: string; reactions: MessageReaction[] };
        updateReactions(p.messageId, p.reactions);
        break;
      }
      case 'message:pinned':
      case 'message:unpinned': {
        const p = event.payload as { chatId?: string };
        if (p.chatId && _queryClient) {
          _queryClient.invalidateQueries({ queryKey: ['pinned', p.chatId] });
        }
        break;
      }
      case 'message:read': {
        const p = event.payload as { chatId: string; userId: string; lastReadAt: string };
        updateReadReceipt(p.chatId, p.userId, p.lastReadAt);
        break;
      }
      case 'typing:start': {
        const p = event.payload as { userId: string; chatId: string };
        const now = Date.now();
        set((s) => ({
          typingUsers: [
            ...s.typingUsers.filter(
              (t) => !(t.userId === p.userId && t.chatId === p.chatId)
            ),
            { userId: p.userId, chatId: p.chatId, expiresAt: now + 5000 },
          ],
        }));
        break;
      }
      case 'typing:stop': {
        const p = event.payload as { userId: string; chatId: string };
        set((s) => ({
          typingUsers: s.typingUsers.filter(
            (t) => !(t.userId === p.userId && t.chatId === p.chatId)
          ),
        }));
        break;
      }
      default:
        break;
    }
  },
}));
