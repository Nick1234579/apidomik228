import { create } from "zustand";
import type { Message, Reaction, WsEvent } from "@/types";
import { authApi } from "@/api/auth";
import { useAuthStore } from "@/stores/authStore";

interface TypingUser {
  userId: string;
  chatId: string;
  expiresAt: number;
}

interface ChatState {
  messages: Record<string, Message[]>; // chatId → messages
  typingUsers: TypingUser[];
  activeChatId: string;

  setActiveChatId: (id: string) => void;
  setMessages: (chatId: string, msgs: Message[]) => void;
  prependMessages: (chatId: string, msgs: Message[]) => void;
  addMessage: (msg: Message) => void;
  deleteMessage: (messageId: string, chatId: string) => void;
  updateMessage: (messageId: string, chatId: string, patch: Partial<Message>) => void;
  updateReactions: (messageId: string, reactions: Reaction[]) => void;
  handleWsEvent: (event: WsEvent) => void;
}

const GROUP_CHAT_ID = "00000000-0000-0000-0000-000000000001";

export const useChatStore = create<ChatState>((set, get) => ({
  messages: {},
  typingUsers: [],
  activeChatId: GROUP_CHAT_ID,

  setActiveChatId: (id) => set({ activeChatId: id }),

  setMessages: (chatId, msgs) =>
    set((s) => ({ messages: { ...s.messages, [chatId]: msgs } })),

  prependMessages: (chatId, msgs) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [chatId]: [...msgs, ...(s.messages[chatId] ?? [])],
      },
    })),

  addMessage: (msg) =>
    set((s) => {
      const existing = s.messages[msg.chatId] ?? [];
      // Защита от дублей — WS и REST могут оба прислать одно сообщение
      if (existing.some((m) => m.id === msg.id)) return s;
      return {
        messages: {
          ...s.messages,
          [msg.chatId]: [...existing, msg],
        },
      };
    }),

  deleteMessage: (messageId, chatId) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [chatId]: (s.messages[chatId] ?? []).map((m) =>
          m.id === messageId ? { ...m, isDeleted: true } : m
        ),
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

  handleWsEvent: (event) => {
    const { addMessage, deleteMessage, updateMessage, updateReactions } = get();
    switch (event.type) {
      case "message:new":
        addMessage(event.payload);
        break;
      case "message:deleted":
        deleteMessage(event.payload.messageId, event.payload.chatId);
        break;
      case "message:edit":
        updateMessage(event.payload.id, event.payload.chatId, {
          content: event.payload.content,
          updatedAt: event.payload.updatedAt,
        });
        break;
      case "reaction:update":
        updateReactions(event.payload.messageId, event.payload.reactions);
        break;
      case "typing:start": {
        const now = Date.now();
        set((s) => ({
          typingUsers: [
            ...s.typingUsers.filter(
              (t) => !(t.userId === event.payload.userId && t.chatId === event.payload.chatId)
            ),
            { userId: event.payload.userId, chatId: event.payload.chatId, expiresAt: now + 5000 },
          ],
        }));
        break;
      }
      case "typing:stop":
        set((s) => ({
          typingUsers: s.typingUsers.filter(
            (t) => !(t.userId === event.payload.userId && t.chatId === event.payload.chatId)
          ),
        }));
        break;
      case "user:banned": {
        const me = useAuthStore.getState().user;
        const bannedId = event.payload.userId.trim().toLowerCase();
        if (me?.id && me.id.trim().toLowerCase() === bannedId) {
          useAuthStore.getState().logout();
          void authApi.logout().catch(() => {});
          window.location.assign("/login");
        }
        break;
      }
      default:
        break;
    }
  },
}));
