import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useAuthStore } from "@/stores/authStore";
import styles from "./PinnedMessage.module.css";

interface PinnedMsg {
  id: string;
  content?: string;
  type: string;
  senderFirstName: string;
  senderLastName: string;
}

export function PinnedMessage({ chatId }: { chatId: string }) {
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const isMod = user?.role === "owner" || user?.role === "moderator";

  const { data: pinned = [] } = useQuery<PinnedMsg[]>({
    queryKey: ["pinned", chatId],
    queryFn: () => api.get<PinnedMsg[]>(`/messages/pinned?chatId=${chatId}`),
    staleTime: 30_000,
  });

  const unpinMutation = useMutation({
    mutationFn: (msgId: string) => api.post(`/messages/${msgId}/unpin`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pinned", chatId] }),
  });

  if (!pinned.length) return null;
  const top = pinned[0];

  return (
    <div className={styles.pinned}>
      <span className={styles.pin}>📌</span>
      <div className={styles.content}>
        <div className={styles.label}>Закреплено · {top.senderFirstName} {top.senderLastName}</div>
        <div className={styles.text}>
          {top.type === "image" ? "📸 Фото" : top.content}
        </div>
      </div>
      {isMod && (
        <button
          className={styles.unpin}
          onClick={() => unpinMutation.mutate(top.id)}
          title="Открепить"
        >✕</button>
      )}
    </div>
  );
}
