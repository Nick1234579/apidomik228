import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { api } from "@/api/client";
import { Avatar } from "@/components/ui/Avatar";
import styles from "./SearchBar.module.css";

interface SearchResult {
  id: string;
  content: string;
  createdAt: string;
  senderFirstName: string;
  senderLastName: string;
  senderAvatarUrl?: string;
}

interface SearchBarProps {
  chatId: string;
  onClose: () => void;
  onJump?: (messageId: string) => void;
}

export function SearchBar({ chatId, onClose, onJump }: SearchBarProps) {
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const { data: results = [], isFetching } = useQuery<SearchResult[]>({
    queryKey: ["search", chatId, q],
    queryFn: () => api.get<SearchResult[]>(`/messages/search?q=${encodeURIComponent(q)}&chatId=${chatId}`),
    enabled: q.length >= 2,
    staleTime: 10_000,
  });

  return (
    <div className={styles.overlay}>
      <div className={styles.panel}>
        <div className={styles.header}>
          <span className={styles.icon}>🔍</span>
          <input
            ref={inputRef}
            className={styles.input}
            placeholder="Поиск по сообщениям..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button className={styles.close} onClick={onClose}>✕</button>
        </div>

        <div className={styles.results}>
          {q.length < 2 && (
            <div className={styles.hint}>Введите минимум 2 символа</div>
          )}
          {q.length >= 2 && isFetching && (
            <div className={styles.hint}>Поиск...</div>
          )}
          {q.length >= 2 && !isFetching && results.length === 0 && (
            <div className={styles.hint}>Ничего не найдено</div>
          )}
          {results.map((r) => (
            <div
              key={r.id}
              className={styles.result}
              style={{ cursor: "pointer" }}
              onClick={() => { onJump?.(r.id); onClose(); }}
            >
              <Avatar src={r.senderAvatarUrl} firstName={r.senderFirstName} lastName={r.senderLastName} size="sm" />
              <div className={styles.resultBody}>
                <div className={styles.resultMeta}>
                  <span className={styles.resultName}>{r.senderFirstName} {r.senderLastName}</span>
                  <span className={styles.resultTime}>{dayjs(r.createdAt).format("D MMM, HH:mm")}</span>
                </div>
                <div className={styles.resultText}>{highlight(r.content, q)}</div>
              </div>
              <span style={{ fontSize: 12, color: "var(--color-honey-dark)", flexShrink: 0 }}>→</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Подсветка найденного текста
function highlight(text: string, q: string): React.ReactNode {
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark style={{ background: "#fde8b8", borderRadius: 2 }}>{text.slice(idx, idx + q.length)}</mark>
      {text.slice(idx + q.length)}
    </>
  );
}
