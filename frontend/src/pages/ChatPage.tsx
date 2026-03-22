import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import { ChatWindow } from "@/components/chat/ChatWindow";
import { api } from "@/api/client";
import { GROUP_CHAT_ID } from "@/types";
import type { SidebarChat } from "@/types";

export default function ChatPage() {
  const { chatId } = useParams();
  const activeChatId = chatId ?? GROUP_CHAT_ID;
  const isMainGroup = activeChatId === GROUP_CHAT_ID;

  const { data: chatList = [] } = useQuery<SidebarChat[]>({
    queryKey: ["chats"],
    queryFn: () => api.get<SidebarChat[]>("/chats"),
    enabled: !isMainGroup,
  });

  const chat = !isMainGroup ? chatList.find((c) => c.chatId === activeChatId) : undefined;

  const dmPartner = chat?.kind === "direct" && chat.userId
    ? {
        userId: chat.userId,
        firstName: chat.firstName ?? "",
        lastName: chat.lastName ?? "",
        avatarUrl: chat.avatarUrl ?? undefined,
      }
    : undefined;

  const title = isMainGroup
    ? "🐝 Апи Домик — Общий чат"
    : chat?.kind === "group"
      ? `👥 ${chat.groupName}`
      : dmPartner
        ? `${dmPartner.firstName} ${dmPartner.lastName}`
        : "💬 Чат";

  const subtitle = isMainGroup
    ? "Все участники сообщества"
    : chat?.kind === "group"
      ? `${chat.memberCount} участник(ов)`
      : "";

  return (
    <AppLayout>
      <ChatWindow chatId={activeChatId} title={title} subtitle={subtitle} dmPartner={dmPartner} />
    </AppLayout>
  );
}
