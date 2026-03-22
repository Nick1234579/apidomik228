import { api } from "./client";
import type { Message, Reaction } from "@/types";

export const messagesApi = {
  getMessages: (chatId: string, params?: { limit?: number; before?: string }) => {
    const query = new URLSearchParams({ chatId });
    if (params?.limit) query.set("limit", String(params.limit));
    if (params?.before) query.set("before", params.before);
    return api.get<Message[]>(`/messages?${query}`);
  },

  sendMessage: (data: {
    chatId: string;
    content?: string;
    replyToId?: string;
    type?: "text" | "image";
  }) => api.post<Message>("/messages", data),

  uploadImage: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return api.upload<{ url: string }>("/messages/upload", fd);
  },

  deleteMessage: (messageId: string) =>
    api.delete<{ ok: boolean }>(`/messages/${messageId}`),

  reactToMessage: (messageId: string, emoji: string) =>
    api.post<Reaction[]>(`/messages/${messageId}/react`, { emoji }),

  getReactions: (messageId: string) =>
    api.get<Reaction[]>(`/messages/${messageId}/reactions`),

  editMessage: (id: string, content: string) =>
    api.patch<{ id: string; chatId: string; content: string; updatedAt: string }>(
      `/messages/${id}`,
      { content }
    ),
};
