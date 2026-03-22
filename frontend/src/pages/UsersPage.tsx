import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { usersApi } from "@/api/users";
import { useAuthStore } from "@/stores/authStore";
import { AppLayout } from "@/components/layout/AppLayout";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ROLE_EMOJI, ROLE_LABELS } from "@/types";
import type { User } from "@/types";
import styles from "./UsersPage.module.css";

export default function UsersPage() {
  const currentUser = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");

  const { data: users = [], isLoading } = useQuery({
    queryKey: ["users"],
    queryFn: usersApi.getUsers,
    refetchInterval: 15000, // обновлять онлайн-статус каждые 15 сек
    staleTime: 0,
  });

  const banMutation = useMutation({
    mutationFn: ({ userId }: { userId: string }) =>
      usersApi.banUser(userId),
    onSuccess: () => {
      toast.success("Пользователь заблокирован");
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const unbanMutation = useMutation({
    mutationFn: ({ userId }: { userId: string }) =>
      usersApi.unbanUser(userId),
    onSuccess: () => {
      toast.success("Пользователь разблокирован");
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleDirect = async (userId: string) => {
    try {
      const { chatId } = await usersApi.getOrCreateDirect(userId);
      navigate(`/chat/${chatId}`);
    } catch (e) {
      toast.error("Ошибка открытия чата");
    }
  };

  const isMod = currentUser?.role === "owner" || currentUser?.role === "moderator";

  // Фильтрация по имени, фамилии, email
  const filtered = useMemo(() => {
    if (!search.trim()) return users;
    const q = search.trim().toLowerCase();
    return users.filter((u) =>
      `${u.firstName} ${u.lastName}`.toLowerCase().includes(q) ||
      (u.email && u.email.toLowerCase().includes(q))
    );
  }, [users, search]);

  if (isLoading) {
    return (
      <AppLayout>
        <div style={{ padding: 32, color: "var(--color-text-muted)" }}>Загрузка...</div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className={styles.page}>
        <div className={styles.header}>
          <h1>🐝 Участники сообщества</h1>
          <span className={styles.count}>{users.length} человек</span>
        </div>

        <div className={styles.searchWrap}>
          <input
            className={styles.searchInput}
            type="text"
            placeholder="🔍 Найти участника..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              className={styles.searchClear}
              onClick={() => setSearch("")}
            >✕</button>
          )}
        </div>

        {filtered.length === 0 && search && (
          <div style={{ textAlign: "center", padding: 32, color: "var(--color-text-muted)" }}>
            Никого не найдено по запросу «{search}»
          </div>
        )}

        <div className={styles.list}>
          {filtered.map((u) => (
            <UserCard
              key={u.id}
              user={u}
              isMe={u.id === currentUser?.id}
              isMod={isMod}
              isOwner={currentUser?.role === "owner"}
              onDirect={() => handleDirect(u.id)}
              onBan={() => banMutation.mutate({ userId: u.id })}
              onUnban={() => unbanMutation.mutate({ userId: u.id })}
            />
          ))}
        </div>
      </div>
    </AppLayout>
  );
}

interface UserCardProps {
  user: User;
  isMe: boolean;
  isMod: boolean;
  isOwner: boolean;
  onDirect: () => void;
  onBan: () => void;
  onUnban: () => void;
}

function UserCard({ user, isMe, isMod, isOwner, onDirect, onBan, onUnban }: UserCardProps) {
  return (
    <div className={styles.card}>
      <Avatar
        src={user.avatarUrl}
        firstName={user.firstName}
        lastName={user.lastName}
        size="md"
      />
      <div className={styles.info}>
        <div className={styles.name}>
          {ROLE_EMOJI[user.role]} {user.firstName} {user.lastName}
          {isMe && <span className={styles.badge}>Это вы</span>}
          {user.status === "banned" && <span className={styles.banned}>Заблокирован</span>}
        </div>
        <div className={styles.role}>
          <span className={styles.onlineDot} style={{ background: (user as any).isOnline ? "#4caf50" : "#bbb" }} />
          {(user as any).isOnline ? "Онлайн" : "Офлайн"} · {ROLE_LABELS[user.role]}
        </div>
        {user.bio && <div className={styles.bio}>{user.bio}</div>}
      </div>
      <div className={styles.actions}>
        {!isMe && (
          <Button size="sm" variant="secondary" onClick={onDirect}>
            ✉️ Написать
          </Button>
        )}
        {!isMe && isMod && user.role !== "owner" && (
          user.status === "banned" ? (
            <Button size="sm" variant="ghost" onClick={onUnban}>
              Разбанить
            </Button>
          ) : (
            <Button size="sm" variant="danger" onClick={onBan}>
              Заблокировать
            </Button>
          )
        )}
      </div>
    </div>
  );
}
