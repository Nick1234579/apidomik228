import { useState, useEffect, useRef, useCallback } from "react";
import dayjs from "dayjs";
import "dayjs/locale/ru";
import { Avatar } from "@/components/ui/Avatar";
import type { Message, Reaction } from "@/types";
import { ROLE_LABELS, ROLE_EMOJI } from "@/types";
import { MessageText } from "./MessageText";
import { messagesApi } from "@/api/messages";
import styles from "./MessageBubble.module.css";

dayjs.locale("ru");

// Быстрые эмодзи для реакций
const QUICK_EMOJI = ["👍", "❤️", "😂", "😮", "🔥", "🐝", "👏", "🙏"];

interface MessageBubbleProps {
  message: Message;
  isOwn: boolean;
  canDelete: boolean;
  canPin?: boolean;
  onReply: (msg: Message) => void;
  onDelete: (msgId: string) => void;
  onPin?: (msgId: string) => void;
  onEdit?: (msg: Message) => void;
  onImageClick?: (src: string) => void;
  onReactionsUpdate?: (messageId: string, reactions: Reaction[]) => void;
}

export function MessageBubble({
  message,
  isOwn,
  canDelete,
  canPin,
  onReply,
  onDelete,
  onPin,
  onEdit,
  onImageClick,
  onReactionsUpdate,
}: MessageBubbleProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [showActions, setShowActions] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [isRead, setIsRead] = useState(false);

  // Показываем ✓✓ через 2 секунды после отправки (визуальный polish)
  useEffect(() => {
    if (!isOwn) return;
    const timer = setTimeout(() => setIsRead(true), 2000);
    return () => clearTimeout(timer);
  }, [isOwn, message.id]);

  // Клик вне сообщения — закрыть панель (pointerdown + таймер, чтобы не съесть тот же клик что открыл)
  useEffect(() => {
    if (!showActions) return;

    const onDocPointerDown = (e: PointerEvent) => {
      const el = e.target;
      if (!(el instanceof Node)) return;
      if (!rootRef.current?.contains(el)) {
        setShowActions(false);
        setShowEmoji(false);
      }
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowActions(false);
        setShowEmoji(false);
      }
    };

    const t = window.setTimeout(() => {
      document.addEventListener("pointerdown", onDocPointerDown);
      document.addEventListener("keydown", onKey);
    }, 0);

    return () => {
      window.clearTimeout(t);
      document.removeEventListener("pointerdown", onDocPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showActions]);

  const handleStackClick = useCallback((e: React.MouseEvent) => {
    const el = e.target instanceof Element ? e.target : null;
    if (!el) return;
    if (el.closest("a")) return;
    if (el.closest("[data-msg-toolbar]")) return;
    setShowActions((v) => !v);
  }, []);

  if (message.type === "system") {
    return (
      <div style={{ textAlign: "center", fontSize: 12, color: "var(--color-text-muted)", padding: "4px 0" }}>
        {message.content}
      </div>
    );
  }

  const time = dayjs(message.createdAt).format("HH:mm");
  const fullTime = dayjs(message.createdAt).format("D MMMM YYYY, HH:mm");
  const role = message.senderRole;
  const imgSrc = message.imageUrl ?? (message.type === "image" ? message.content : null);
  const isSticker = !!(imgSrc && imgSrc.startsWith("/brand/sticker"));
  const reactions = message.reactions ?? [];

  const handleReact = async (emoji: string) => {
    setShowEmoji(false);
    try {
      const updated = await messagesApi.reactToMessage(message.id, emoji);
      // Optimistically update via callback — WebSocket will also broadcast
      onReactionsUpdate?.(message.id, updated);
    } catch {
      // Ignore errors silently; WS will correct state anyway
    }
  };

  return (
    <div
      ref={rootRef}
      className={`${styles.row} ${isOwn ? styles.own : ""}`}
      data-msg-id={message.id}
    >
      {!isOwn && (
        <div className={styles.avatar}>
          <Avatar
            src={message.senderAvatarUrl}
            firstName={message.senderFirstName ?? "?"}
            lastName={message.senderLastName ?? ""}
            size="sm"
          />
        </div>
      )}

      <div className={styles.bubbleWrap}>
        {!isOwn && (
          <div className={styles.meta}>
            <span className={styles.senderName}>
              {message.senderFirstName} {message.senderLastName}
            </span>
            {role && role !== "member" && (role === "owner" || role === "moderator") && (
              <span className={`${styles.roleTag} ${styles[role]}`}>
                {ROLE_EMOJI[role]} {ROLE_LABELS[role]}
              </span>
            )}
          </div>
        )}

        <div
          className={`${styles.bubbleStack} ${isOwn ? styles.bubbleStackOwn : ""}`}
          onClick={handleStackClick}
        >
          {showActions && !message.isDeleted && (
            <div className={styles.actions} data-msg-toolbar>
              <div className={styles.emojiAnchor}>
                <button type="button" className={styles.actionBtn} title="Реакция" onClick={() => setShowEmoji((v) => !v)}>😊</button>
                {showEmoji && (
                  <div className={styles.emojiPicker}>
                    {QUICK_EMOJI.map((e) => (
                      <button type="button" key={e} className={styles.emojiBtn} onClick={() => handleReact(e)}>{e}</button>
                    ))}
                  </div>
                )}
              </div>
              <button type="button" className={styles.actionBtn} title="Ответить" onClick={() => onReply(message)}>↩️</button>
              {isOwn && onEdit && message.type === "text" && (
                <button type="button" className={styles.actionBtn} title="Редактировать" onClick={() => onEdit(message)}>✏️</button>
              )}
              {canPin && onPin && (
                <button type="button" className={styles.actionBtn} title="Закрепить" onClick={() => onPin(message.id)}>📌</button>
              )}
              {canDelete && (
                <button type="button" className={`${styles.actionBtn} ${styles.delete}`} title="Удалить" onClick={() => onDelete(message.id)}>🗑️</button>
              )}
            </div>
          )}

          <div className={styles.box}>
            {/* Reply preview */}
            {message.replyToId && (() => {
              const isImg = message.replyContent?.startsWith("http");
              return (
                <div className={styles.reply}>
                  <div className={styles.replySender}>{message.replySenderFirstName ?? "Сообщение"}</div>
                  {isImg ? (
                    <img src={message.replyContent!} alt="" className={styles.replyThumb} onClick={(e) => { e.stopPropagation(); onImageClick?.(message.replyContent!); }} />
                  ) : (
                    <div className={styles.replyText}>{message.replyContent || "🖼 Изображение"}</div>
                  )}
                </div>
              );
            })()}

            {/* Закреплено */}
            {(message as any).isPinned && (
              <div style={{ fontSize: 10, color: "var(--color-honey-dark)", marginBottom: 4 }}>📌 Закреплено</div>
            )}

            {/* Content */}
            {message.isDeleted ? (
              <span className={styles.deleted}>🚫 Сообщение удалено</span>
            ) : imgSrc ? (
              <img
                src={imgSrc}
                alt="Изображение"
                className={isSticker ? styles.stickerImage : styles.messageImage}
                onClick={isSticker ? undefined : (e) => {
                  e.stopPropagation();
                  onImageClick?.(imgSrc);
                }}
              />
            ) : (
              <MessageText text={message.content ?? ""} />
            )}

            {/* Время */}
            <div className={styles.time}>
              {message.updatedAt && (
                <span style={{ fontSize: 10, color: "var(--color-text-muted)" }}>изменено</span>
              )}
              <span className={styles.timeText}>
                {time}
                <span className={styles.timeTooltip}>{fullTime}</span>
              </span>
              {isOwn && (
                isRead
                  ? <span className={styles.checkDouble}>✓✓</span>
                  : <span className={styles.check}>✓</span>
              )}
            </div>
          </div>
        </div>

        {/* Реакции */}
        {reactions.length > 0 && (
          <div className={styles.reactions}>
            {reactions.map((r) => (
              <button
                key={r.emoji}
                type="button"
                className={`${styles.reaction} ${r.hasMyReaction ? styles.myReaction : ""}`}
                onClick={() => handleReact(r.emoji)}
              >
                {r.emoji} {r.count}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
