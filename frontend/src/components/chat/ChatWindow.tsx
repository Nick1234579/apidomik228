import { useRef, useEffect, useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import "dayjs/locale/ru";
import toast from "react-hot-toast";
import { messagesApi } from "@/api/messages";
import { api } from "@/api/client";
import { useChatStore } from "@/stores/chatStore";
import { useAuthStore } from "@/stores/authStore";
import { useWebSocket } from "@/hooks/useWebSocket";
import { Avatar } from "@/components/ui/Avatar";
import { MessageBubble } from "./MessageBubble";
import { OwnerBanner } from "./OwnerBanner";
import { PinnedMessage } from "./PinnedMessage";
import { SearchBar } from "./SearchBar";
import { StickerPicker } from "./StickerPicker";
import { EmojiPicker } from "./EmojiPicker";
import { ROLE_EMOJI } from "@/types";
import type { Message, WsEvent } from "@/types";
import { compressImage } from "@/utils/compressImage";
import styles from "./ChatWindow.module.css";

function playNotification() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // AudioContext may be unavailable in some environments
  }
}

dayjs.locale("ru");

const GROUP_CHAT_ID = "00000000-0000-0000-0000-000000000001";

// compressImage импортирован из @/utils/compressImage

interface DmPartner {
  userId: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
}

interface ChatWindowProps {
  chatId?: string;
  title?: string;
  subtitle?: string;
  dmPartner?: DmPartner;
}

// Лайтбокс для просмотра фото с кнопкой скачивания
function Lightbox({ src, onClose }: { src: string; onClose: () => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const resp = await fetch(src);
      const blob = await resp.blob();
      const file = new File([blob], `apidome-${Date.now()}.jpg`, { type: blob.type || "image/jpeg" });

      // На мобиле (iOS/Android) — нативное меню «Поделиться» → «Сохранить изображение»
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }

      // На десктопе — обычное скачивание
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      window.open(src, "_blank");
    }
  };

  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)",
      zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center",
      cursor: "zoom-out", padding: 20,
    }}>
      <img src={src} alt="" style={{ maxWidth: "100%", maxHeight: "100%", borderRadius: 8, objectFit: "contain" }} onClick={(e) => e.stopPropagation()} />
      {/* Кнопка скачивания — safe-area для нотча */}
      <button onClick={handleDownload} style={{
        position: "fixed", top: "max(16px, env(safe-area-inset-top, 16px))", left: 20,
        background: "rgba(255,255,255,0.2)", backdropFilter: "blur(8px)",
        border: "none", color: "#fff", fontSize: 22, cursor: "pointer",
        borderRadius: 10, padding: "10px 16px", lineHeight: 1,
        display: "flex", alignItems: "center", gap: 6,
        minHeight: 44, minWidth: 44,
      }}>
        <span>⬇</span>
        <span style={{ fontSize: 14 }}>Сохранить</span>
      </button>
      {/* Кнопка закрытия — safe-area для нотча */}
      <button onClick={onClose} style={{
        position: "fixed", top: "max(16px, env(safe-area-inset-top, 16px))", right: 20,
        background: "rgba(255,255,255,0.2)", backdropFilter: "blur(8px)",
        border: "none", color: "#fff", fontSize: 28, cursor: "pointer",
        borderRadius: 10, padding: "8px 14px", lineHeight: 1,
        minHeight: 44, minWidth: 44,
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>✕</button>
    </div>
  );
}

export function ChatWindow({
  chatId = GROUP_CHAT_ID,
  title = "Апи-Домик — Общий чат",
  subtitle = "Сообщество пчеловодов",
  dmPartner,
}: ChatWindowProps) {
  const user = useAuthStore((s) => s.user);
  const { messages, setMessages, prependMessages, addMessage, deleteMessage, updateMessage, updateReactions, typingUsers } = useChatStore();
  const chatMessages = messages[chatId] ?? [];
  const qc = useQueryClient();

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stickerBtnRef = useRef<HTMLButtonElement>(null);
  const emojiBtnRef = useRef<HTMLButtonElement>(null);
  const messagesRef = useRef<HTMLDivElement>(null);

  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [showSearch, setShowSearch] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [showStickers, setShowStickers] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteSelected, setInviteSelected] = useState<string[]>([]);

  const { sendEvent } = useWebSocket({
    onEvent: useCallback((event: WsEvent) => {
      if (
        event.type === "message:new" &&
        event.payload.chatId === chatId &&
        event.payload.senderId !== user?.id
      ) {
        playNotification();
      }
    }, [chatId, user?.id]),
  });
  const isMod = user?.role === "owner" || user?.role === "moderator";
  const isGroupChat = chatId !== GROUP_CHAT_ID && !dmPartner;

  // Участники группового чата
  interface GroupMember {
    id: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
    role: string;
    status: string;
  }
  const { data: groupMembers = [] } = useQuery<GroupMember[]>({
    queryKey: ["chat-members", chatId],
    queryFn: () => api.get<GroupMember[]>(`/chats/${chatId}/members`),
    enabled: isGroupChat && showMembers,
  });

  // Все пользователи для модалки приглашения
  interface UserItem { id: string; firstName: string; lastName: string; avatarUrl: string | null; role: string; status: string; }
  const { data: allUsers = [] } = useQuery<UserItem[]>({
    queryKey: ["users"],
    queryFn: () => api.get<UserItem[]>("/users"),
    enabled: showInviteModal,
  });

  const inviteMutation = useMutation({
    mutationFn: (userIds: string[]) => api.post(`/chats/${chatId}/invite`, { userIds }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["chat-members", chatId] });
      toast.success("Участники добавлены");
      setShowInviteModal(false);
      setInviteSelected([]);
    },
    onError: (e: any) => toast.error(e.message ?? "Ошибка"),
  });

  // When editing message changes, pre-fill textarea
  useEffect(() => {
    if (editingMessage) {
      setText(editingMessage.content ?? "");
      setTimeout(() => {
        const ta = textareaRef.current;
        if (ta) {
          ta.style.height = "auto";
          ta.style.height = `${Math.min(ta.scrollHeight, 150)}px`;
          ta.focus();
          ta.setSelectionRange(ta.value.length, ta.value.length);
        }
      }, 0);
    }
  }, [editingMessage]);

  const handleScroll = () => {
    const el = messagesRef.current;
    if (!el) return;
    const fromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBtn(fromBottom > 150);
  };

  // Keyboard shortcut Ctrl+F / Ctrl+K to open search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "f" || e.key === "k")) {
        e.preventDefault();
        setShowSearch(true);
      }
      // Escape cancels editing
      if (e.key === "Escape" && editingMessage) {
        setEditingMessage(null);
        setText("");
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [editingMessage]);

  // Онлайн-счётчик (только для группового чата)
  const { data: onlineData } = useQuery<{ count: number }>({
    queryKey: ["online"],
    queryFn: () => api.get<{ count: number }>("/online"),
    enabled: chatId === GROUP_CHAT_ID,
    refetchInterval: 30_000,
    staleTime: 20_000,
  });

  // Загрузка сообщений
  const { isLoading } = useQuery({
    queryKey: ["messages", chatId],
    queryFn: async () => {
      const msgs = await messagesApi.getMessages(chatId, { limit: 50 });
      setMessages(chatId, msgs);
      setHasMore(msgs.length === 50);
      return msgs;
    },
  });

  // Отметить прочитанным при открытии
  useEffect(() => {
    api.post("/messages/read", { chatId }).catch(() => {});
    qc.invalidateQueries({ queryKey: ["unread"] });
  }, [chatId]);

  // Scroll to bottom при новых сообщениях
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages.length]);

  // Загрузить более старые сообщения
  const loadMore = async () => {
    if (loadingMore || !hasMore || chatMessages.length === 0) return;
    setLoadingMore(true);
    try {
      const oldest = chatMessages[0];
      const older = await messagesApi.getMessages(chatId, { limit: 50, before: oldest.id });
      if (older.length > 0) {
        const scrollEl = messagesRef.current;
        const prevHeight = scrollEl?.scrollHeight ?? 0;
        prependMessages(chatId, older);
        setHasMore(older.length === 50);
        // Сохраняем позицию скролла
        requestAnimationFrame(() => {
          if (scrollEl) scrollEl.scrollTop = scrollEl.scrollHeight - prevHeight;
        });
      } else {
        setHasMore(false);
      }
    } catch {}
    setLoadingMore(false);
  };

  // Отправка сообщения
  const sendMutation = useMutation({
    mutationFn: (data: { content?: string; replyToId?: string; type?: "text" | "image" }) =>
      messagesApi.sendMessage({ chatId, ...data }),
    onSuccess: (msg) => { addMessage(msg); },
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => { setText(""); setReplyTo(null); },
  });

  // Редактирование сообщения
  const editMutation = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      messagesApi.editMessage(id, content),
    onSuccess: (updatedMsg) => {
      updateMessage(updatedMsg.id, updatedMsg.chatId, {
        content: updatedMsg.content,
        updatedAt: updatedMsg.updatedAt,
      });
      setEditingMessage(null);
      setText("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Загрузка изображения (со сжатием на клиенте)
  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const compressed = await compressImage(file);
      const { url } = await messagesApi.uploadImage(compressed);
      const msg = await messagesApi.sendMessage({ chatId, type: "image", content: url, replyToId: replyTo?.id });
      addMessage(msg);
      setReplyTo(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Удаление — сразу обновляем UI + через WS для других клиентов
  const deleteMutation = useMutation({
    mutationFn: messagesApi.deleteMessage,
    onSuccess: (_data, messageId) => {
      deleteMessage(messageId, chatId);
      qc.invalidateQueries({ queryKey: ["messages", chatId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Закрепить сообщение
  const pinMutation = useMutation({
    mutationFn: (msgId: string) => api.post(`/messages/${msgId}/pin`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["pinned", chatId] }); toast.success("Закреплено"); },
    onError: (e: Error) => toast.error(e.message),
  });

  // Автовысота textarea
  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value);
    const ta = e.target;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 150)}px`;
  };

  const handleSend = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (editingMessage) {
      editMutation.mutate({ id: editingMessage.id, content: trimmed });
    } else {
      sendMutation.mutate({ content: trimmed, replyToId: replyTo?.id, type: "text" });
    }
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadMutation.mutate(file);
    e.target.value = "";
  };

  // Отправка стикера — загружаем в MinIO чтобы получить нормальный URL
  const insertEmojiInComposer = (emoji: string) => {
    const ta = textareaRef.current;
    if (!ta) {
      setText((t) => t + emoji);
      return;
    }
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const next = text.slice(0, start) + emoji + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      ta.focus();
      const pos = start + emoji.length;
      ta.setSelectionRange(pos, pos);
      ta.style.height = "auto";
      ta.style.height = `${Math.min(ta.scrollHeight, 150)}px`;
    });
  };

  const handleStickerSelect = async (src: string) => {
    setShowStickers(false);
    try {
      const resp = await fetch(src);
      const blob = await resp.blob();
      const file = new File([blob], "sticker.jpg", { type: "image/jpeg" });
      uploadMutation.mutate(file);
    } catch {
      toast.error("Не удалось отправить стикер");
    }
  };

  // Начать редактирование (вызывается из MessageBubble)
  const handleEditMessage = (msg: Message) => {
    setReplyTo(null);
    setEditingMessage(msg);
  };

  // Отмена редактирования
  const cancelEditing = () => {
    setEditingMessage(null);
    setText("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  };

  // Группировка по датам
  const messagesByDate: { date: string; messages: Message[] }[] = [];
  for (const msg of chatMessages) {
    const date = dayjs(msg.createdAt).format("D MMMM YYYY");
    const last = messagesByDate[messagesByDate.length - 1];
    if (last && last.date === date) { last.messages.push(msg); }
    else { messagesByDate.push({ date, messages: [msg] }); }
  }

  const currentlyTyping = typingUsers
    .filter((t) => t.chatId === chatId && t.userId !== user?.id && t.expiresAt > Date.now())
    .map((t) => t.userId);

  if (!user) return null;

  return (
    <div className={styles.window}>
      {/* Header (desktop) */}
      <div className={styles.header}>
        {dmPartner ? (
          <Avatar
            src={dmPartner.avatarUrl ?? null}
            firstName={dmPartner.firstName}
            lastName={dmPartner.lastName}
            size="sm"
          />
        ) : (
          <span style={{ fontSize: 24 }}>💬</span>
        )}
        <div
          className={styles.headerCenter}
          onClick={() => { if (isGroupChat) setShowMembers((v) => !v); }}
          style={isGroupChat ? { cursor: "pointer" } : undefined}
          title={isGroupChat ? "Показать участников" : undefined}
        >
          <div className={styles.headerTitle}>{title}</div>
          <div className={styles.headerSub}>
            {subtitle}
            {chatId === GROUP_CHAT_ID && onlineData?.count ? (
              <span style={{ marginLeft: 8, color: "#4caf50", fontWeight: 600 }}>
                🟢 {onlineData.count} онлайн
              </span>
            ) : null}
          </div>
        </div>
        {isGroupChat && (
          <button
            className={styles.searchBtn}
            onClick={() => setShowMembers((v) => !v)}
            title="Участники группы"
            style={showMembers ? { background: "var(--color-honey)", color: "#fff", borderRadius: 8 } : undefined}
          >👥</button>
        )}
        <button
          className={styles.searchBtn}
          onClick={() => setShowSearch(true)}
          title="Поиск по сообщениям"
        >🔍</button>
      </div>

      {/* Панель участников группы */}
      {isGroupChat && showMembers && (
        <div style={{
          background: "var(--color-bg-panel)", borderBottom: "1px solid var(--color-border)",
          padding: "8px 16px", maxHeight: 220, overflowY: "auto",
        }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--color-text-muted)", marginBottom: 6, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span>Участники ({groupMembers.length})</span>
            {isMod && (
              <button
                onClick={() => { setShowInviteModal(true); setInviteSelected([]); }}
                style={{
                  background: "var(--color-honey)", border: "none", cursor: "pointer",
                  color: "#fff", fontSize: 12, fontWeight: 600, padding: "3px 10px",
                  borderRadius: 6, lineHeight: 1.4,
                }}
              >+ Добавить</button>
            )}
          </div>
          {groupMembers.length === 0 && (
            <div style={{ fontSize: 13, color: "var(--color-text-muted)" }}>Загрузка...</div>
          )}
          {groupMembers.map((m) => (
            <div key={m.id} style={{
              display: "flex", alignItems: "center", gap: 8,
              padding: "4px 0",
            }}>
              <Avatar src={m.avatarUrl ?? undefined} firstName={m.firstName} lastName={m.lastName} size="sm" />
              <span style={{ fontSize: 14, flex: 1 }}>
                {ROLE_EMOJI[m.role as keyof typeof ROLE_EMOJI] ?? ""} {m.firstName} {m.lastName}
              </span>
              {m.id === user.id ? (
                <span style={{ fontSize: 11, color: "var(--color-honey)", fontWeight: 600 }}>Это вы</span>
              ) : isMod && (
                <button
                  onClick={async () => {
                    if (!confirm(`Удалить ${m.firstName} ${m.lastName} из группы?`)) return;
                    try {
                      await api.delete(`/chats/${chatId}/members/${m.id}`);
                      qc.invalidateQueries({ queryKey: ["chat-members", chatId] });
                      toast.success("Участник удалён");
                    } catch (e: any) {
                      toast.error(e.message ?? "Ошибка");
                    }
                  }}
                  title="Удалить из группы"
                  style={{
                    background: "none", border: "none", cursor: "pointer",
                    color: "#e53935", fontSize: 16, padding: "2px 6px",
                    borderRadius: 6, lineHeight: 1,
                  }}
                >✕</button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Модалка добавления участников */}
      {showInviteModal && (
        <div onClick={() => setShowInviteModal(false)} style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
          zIndex: 999, display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
        }}>
          <div onClick={(e) => e.stopPropagation()} style={{
            background: "var(--color-bg-panel)", borderRadius: 16, padding: 24,
            width: "100%", maxWidth: 400, maxHeight: "70vh", display: "flex", flexDirection: "column",
          }}>
            <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>Добавить участников</h3>
            <div style={{ flex: 1, overflowY: "auto", marginBottom: 12 }}>
              {allUsers
                .filter((u) => u.status !== "banned" && !groupMembers.some((m) => m.id === u.id))
                .map((u) => (
                  <label key={u.id} style={{
                    display: "flex", alignItems: "center", gap: 8, padding: "6px 0", cursor: "pointer",
                  }}>
                    <input
                      type="checkbox"
                      checked={inviteSelected.includes(u.id)}
                      onChange={(e) => {
                        if (e.target.checked) setInviteSelected((s) => [...s, u.id]);
                        else setInviteSelected((s) => s.filter((id) => id !== u.id));
                      }}
                      style={{ accentColor: "var(--color-honey)" }}
                    />
                    <Avatar src={u.avatarUrl ?? undefined} firstName={u.firstName} lastName={u.lastName} size="sm" />
                    <span style={{ fontSize: 14 }}>{u.firstName} {u.lastName}</span>
                  </label>
                ))}
              {allUsers.filter((u) => u.status !== "banned" && !groupMembers.some((m) => m.id === u.id)).length === 0 && (
                <div style={{ fontSize: 13, color: "var(--color-text-muted)", padding: 8 }}>Все пользователи уже в группе</div>
              )}
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button onClick={() => setShowInviteModal(false)} style={{
                padding: "8px 16px", border: "1px solid var(--color-border)", background: "none",
                borderRadius: 8, cursor: "pointer", color: "var(--color-text)",
              }}>Отмена</button>
              <button
                onClick={() => inviteMutation.mutate(inviteSelected)}
                disabled={inviteSelected.length === 0 || inviteMutation.isPending}
                style={{
                  padding: "8px 16px", border: "none", borderRadius: 8, cursor: "pointer",
                  background: inviteSelected.length > 0 ? "var(--color-honey)" : "#ccc",
                  color: "#fff", fontWeight: 600,
                }}
              >
                {inviteMutation.isPending ? "Добавляю..." : `Добавить (${inviteSelected.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Owner banner — только в общем чате */}
      {chatId === GROUP_CHAT_ID && <OwnerBanner />}

      {/* Закреплённое сообщение */}
      <PinnedMessage chatId={chatId} />

      {/* Messages */}
      <div className={styles.messages} ref={messagesRef} onScroll={handleScroll} style={{ position: "relative" }}>
        {/* Кнопка "загрузить ещё" */}
        {hasMore && !isLoading && chatMessages.length > 0 && (
          <div style={{ textAlign: "center", padding: "8px 0" }}>
            <button
              onClick={loadMore}
              disabled={loadingMore}
              style={{
                background: "var(--color-bg-input)", border: "1px solid var(--color-border)",
                borderRadius: 99, padding: "4px 16px", fontSize: 13,
                color: "var(--color-text-muted)", cursor: "pointer",
              }}
            >
              {loadingMore ? "Загрузка..." : "⬆ Загрузить ещё"}
            </button>
          </div>
        )}

        {isLoading && (
          <div style={{ textAlign: "center", color: "var(--color-text-muted)", padding: 32 }}>
            Загрузка сообщений...
          </div>
        )}

        {chatMessages.length === 0 && !isLoading && (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "var(--color-text-muted)", gap: 12 }}>
            <span style={{ fontSize: 64 }}>🐝</span>
            <div style={{ fontSize: 16, fontWeight: 600 }}>Пока нет сообщений</div>
            <div style={{ fontSize: 14 }}>Будьте первым! Напишите что-нибудь</div>
          </div>
        )}

        {messagesByDate.map(({ date, messages: dayMsgs }) => (
          <div key={date} className={styles.dayGroup}>
            {/* Разделитель дат */}
            <div className={styles.dateDivider}>
              <div className={styles.dateLine} />
              <span className={styles.dateLabel}>{date}</span>
              <div className={styles.dateLine} />
            </div>

            {dayMsgs.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                isOwn={msg.senderId === user.id}
                canDelete={msg.senderId === user.id || user.role === "owner" || user.role === "moderator"}
                canPin={isMod}
                onReply={setReplyTo}
                onDelete={(id) => deleteMutation.mutate(id)}
                onPin={(id) => pinMutation.mutate(id)}
                onImageClick={setLightboxSrc}
                onEdit={handleEditMessage}
                onReactionsUpdate={updateReactions}
              />
            ))}
          </div>
        ))}

        <div ref={bottomRef} />

        {showScrollBtn && (
          <button
            onClick={() => bottomRef.current?.scrollIntoView({ behavior: "smooth" })}
            style={{
              position: "absolute",
              bottom: 80,
              right: 20,
              zIndex: 10,
              background: "var(--color-honey)",
              color: "#fff",
              border: "none",
              borderRadius: "50%",
              width: 44,
              height: 44,
              fontSize: 20,
              cursor: "pointer",
              boxShadow: "var(--shadow-md)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            title="К последнему сообщению"
          >⬇️</button>
        )}
      </div>

      {/* Typing */}
      <div className={styles.typing}>
        {currentlyTyping.length > 0 && "✍️ Кто-то печатает..."}
      </div>

      {/* Input */}
      <div className={styles.inputArea}>
        {/* Edit preview banner */}
        {editingMessage && (
          <div className={styles.editPreview}>
            <span>✏️ Редактирование</span>
            <span className={styles.editPreviewText}>{editingMessage.content}</span>
            <button
              onClick={cancelEditing}
              style={{ border: "none", background: "none", cursor: "pointer", fontSize: 16, flexShrink: 0 }}
            >✕</button>
          </div>
        )}

        {/* Reply preview */}
        {replyTo && !editingMessage && (
          <div className={styles.replyPreview}>
            <span>↩️</span>
            <span className={styles.replyPreviewText}>
              {replyTo.senderFirstName}: {replyTo.type === "image" ? "🖼 Изображение" : (replyTo.content ?? "Изображение")}
            </span>
            <button onClick={() => setReplyTo(null)} style={{ border: "none", background: "none", cursor: "pointer", fontSize: 16 }}>✕</button>
          </div>
        )}

        <div className={styles.inputRow} style={{ position: "relative" }}>
          <div className={styles.inputTools}>
            <button type="button" className={styles.uploadBtn} onClick={() => fileInputRef.current?.click()} title="Отправить фото">📎</button>
            <input type="file" ref={fileInputRef} accept="image/*" onChange={handleFileChange} style={{ display: "none" }} />
            <button
              ref={stickerBtnRef}
              type="button"
              className={styles.uploadBtn}
              onClick={() => {
                setShowEmojis(false);
                setShowStickers((v) => !v);
              }}
              title="Стикеры"
            >🐝</button>
            {showStickers && (
              <StickerPicker
                anchorRef={stickerBtnRef}
                onSelect={handleStickerSelect}
                onClose={() => setShowStickers(false)}
              />
            )}
            <button
              ref={emojiBtnRef}
              type="button"
              className={`${styles.uploadBtn} ${styles.emojiToolBtn}`}
              onClick={() => {
                setShowStickers(false);
                setShowEmojis((v) => !v);
              }}
              title="Эмодзи"
              aria-label="Эмодзи"
            >😀</button>
            {showEmojis && (
              <EmojiPicker
                anchorRef={emojiBtnRef}
                onSelect={(e) => insertEmojiInComposer(e)}
                onClose={() => setShowEmojis(false)}
              />
            )}
          </div>
          <textarea
            ref={textareaRef}
            className={styles.textarea}
            placeholder={editingMessage ? "Введите новый текст..." : "Написать сообщение..."}
            value={text}
            onChange={handleTextChange}
            onKeyDown={handleKeyDown}
            rows={1}
          />
          <button
            className={styles.sendBtn}
            onClick={handleSend}
            disabled={!text.trim() || sendMutation.isPending || editMutation.isPending}
            title={editingMessage ? "Сохранить" : "Отправить"}
          >➤</button>
        </div>
      </div>

      {/* Lightbox */}
      {lightboxSrc && <Lightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />}

      {/* Search */}
      {showSearch && (
        <SearchBar
          chatId={chatId}
          onClose={() => setShowSearch(false)}
          onJump={(msgId) => {
            // Ждём закрытия поиска, потом скроллим
            setTimeout(() => {
              const el = document.querySelector(`[data-msg-id="${msgId}"]`);
              if (el) {
                el.scrollIntoView({ behavior: "smooth", block: "center" });
                (el as HTMLElement).style.transition = "background 0.5s";
                (el as HTMLElement).style.background = "rgba(255, 235, 59, 0.35)";
                setTimeout(() => { (el as HTMLElement).style.background = ""; }, 2000);
              }
            }, 150);
          }}
        />
      )}
    </div>
  );
}
