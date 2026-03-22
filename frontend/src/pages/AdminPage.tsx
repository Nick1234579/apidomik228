import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Navigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuthStore } from "@/stores/authStore";
import { usersApi } from "@/api/users";
import { api } from "@/api/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ROLE_EMOJI, ROLE_LABELS } from "@/types";
import type { User, UserRole } from "@/types";
import styles from "./AdminPage.module.css";

export default function AdminPage() {
  const currentUser = useAuthStore((s) => s.user);
  const qc = useQueryClient();

  // Только owner и moderator
  if (currentUser && currentUser.role === "member") {
    return <Navigate to="/" replace />;
  }

  const { data: users = [], isLoading } = useQuery({
    queryKey: ["users"],
    queryFn: usersApi.getUsers,
    refetchInterval: 10000,
  });

  const banMutation = useMutation({
    mutationFn: (userId: string) => usersApi.banUser(userId),
    onSuccess: () => { toast.success("Заблокирован"); qc.invalidateQueries({ queryKey: ["users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const unbanMutation = useMutation({
    mutationFn: (userId: string) => usersApi.unbanUser(userId),
    onSuccess: () => { toast.success("Разблокирован"); qc.invalidateQueries({ queryKey: ["users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: UserRole }) =>
      usersApi.updateRole(userId, role),
    onSuccess: () => { toast.success("Роль обновлена"); qc.invalidateQueries({ queryKey: ["users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const { data: msgStats } = useQuery({
    queryKey: ["adminStats"],
    queryFn: usersApi.getAdminStats,
    refetchInterval: 30000,
  });

  const { data: sysInfo } = useQuery({
    queryKey: ["systemInfo"],
    queryFn: usersApi.getSystemInfo,
    refetchInterval: 60000,
  });

  const { data: monthlyStats } = useQuery<{
    joinedThisMonth: number;
    leftThisMonth: number;
    totalActive: number;
    dailyJoined: { day: string; count: number }[];
    dailyLeft: { day: string; count: number }[];
  }>({
    queryKey: ["monthlyStats"],
    queryFn: () => api.get("/admin/monthly"),
    refetchInterval: 60000,
  });

  const isOwner = currentUser?.role === "owner" || currentUser?.role === "moderator";

  const stats = {
    total: users.length,
    online: users.filter((u) => (u as any).isOnline).length,
    banned: users.filter((u) => u.status === "banned").length,
    owners: users.filter((u) => u.role === "owner").length,
    mods: users.filter((u) => u.role === "moderator").length,
  };

  return (
    <AppLayout>
      <div className={styles.page}>
        <div className={styles.header}>
          <h1>🛡️ Панель администратора</h1>
          <span className={styles.badge}>{currentUser?.role === "owner" ? "Владелец" : "Модератор"}</span>
        </div>

        {/* Статистика пользователей */}
        <div className={styles.sectionTitle}>Пользователи</div>
        <div className={styles.stats}>
          <StatCard label="Всего" value={stats.total} icon="👥" />
          <StatCard label="Онлайн" value={stats.online} icon="🟢" />
          <StatCard label="Заблокировано" value={stats.banned} icon="🚫" />
          <StatCard label="Модераторов" value={stats.mods} icon="🛡️" />
        </div>

        {/* Статистика сообщений */}
        <div className={styles.sectionTitle}>Сообщения</div>
        <div className={styles.stats}>
          <StatCard label="Всего сообщений" value={msgStats?.totalMessages ?? 0} icon="💬" />
          <StatCard label="Сегодня" value={msgStats?.messagesToday ?? 0} icon="📅" />
          <StatCard label="Активных сегодня" value={msgStats?.activeUsersToday ?? 0} icon="🟢" />
        </div>

        {/* Статистика за месяц */}
        {monthlyStats && (
          <>
            <div className={styles.sectionTitle}>За последние 30 дней</div>
            <div className={styles.stats}>
              <StatCard label="Пришло" value={monthlyStats.joinedThisMonth} icon="📈" />
              <StatCard label="Ушло / забанено" value={monthlyStats.leftThisMonth} icon="📉" />
              <StatCard label="Всего активных" value={monthlyStats.totalActive} icon="✅" />
              <StatCard
                label="Прирост"
                value={monthlyStats.joinedThisMonth - monthlyStats.leftThisMonth}
                icon={monthlyStats.joinedThisMonth >= monthlyStats.leftThisMonth ? "🟢" : "🔴"}
              />
            </div>
          </>
        )}

        {/* Системная информация */}
        {sysInfo && (
          <>
            <div className={styles.sectionTitle}>Система</div>
            <div className={styles.systemInfo}>
              <div className={styles.systemItem}>
                <span className={styles.systemLabel}>Версия</span>
                <span className={styles.systemValue}>v{sysInfo.version}</span>
              </div>
              <div className={styles.systemItem}>
                <span className={styles.systemLabel}>Аптайм</span>
                <span className={styles.systemValue}>{sysInfo.uptime}</span>
              </div>
            </div>
          </>
        )}

        {/* Таблица пользователей */}
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Пользователь</th>
                <th>Email</th>
                <th>Роль</th>
                <th>Статус</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={5} style={{ textAlign: "center", padding: 24 }}>Загрузка...</td></tr>
              ) : users.map((u) => (
                <UserRow
                  key={u.id}
                  user={u}
                  isMe={u.id === currentUser?.id}
                  isOwner={isOwner}
                  currentRole={currentUser?.role ?? "member"}
                  onBan={() => banMutation.mutate(u.id)}
                  onUnban={() => unbanMutation.mutate(u.id)}
                  onRoleChange={(role) => roleMutation.mutate({ userId: u.id, role })}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppLayout>
  );
}

function StatCard({ label, value, icon, valueColor }: { label: string; value: number; icon: string; valueColor?: string }) {
  return (
    <div className={styles.statCard}>
      <span className={styles.statIcon}>{icon}</span>
      <div className={styles.statValue} style={valueColor ? { color: valueColor } : undefined}>{value}</div>
      <div className={styles.statLabel}>{label}</div>
    </div>
  );
}

interface UserRowProps {
  user: User;
  isMe: boolean;
  isOwner: boolean;
  currentRole: UserRole;
  onBan: () => void;
  onUnban: () => void;
  onRoleChange: (role: UserRole) => void;
}

function UserRow({ user, isMe, isOwner, currentRole, onBan, onUnban, onRoleChange }: UserRowProps) {
  const isBanned = user.status === "banned";
  const isOnline = (user as any).isOnline;

  return (
    <tr className={isMe ? styles.meRow : ""}>
      <td>
        <div className={styles.userCell}>
          <Avatar src={user.avatarUrl} firstName={user.firstName} lastName={user.lastName} size="sm" />
          <div>
            <div className={styles.userName}>{user.firstName} {user.lastName}</div>
            <div className={styles.onlineStatus}>
              <span className={styles.dot} style={{ background: isOnline ? "#4caf50" : "#bbb" }} />
              {isOnline ? "Онлайн" : "Офлайн"}
            </div>
          </div>
        </div>
      </td>
      <td className={styles.email}>{user.email}</td>
      <td>
        <span className={`${styles.roleTag} ${styles[user.role]}`}>
          {ROLE_EMOJI[user.role]} {ROLE_LABELS[user.role]}
        </span>
      </td>
      <td>
        <span className={`${styles.statusTag} ${isBanned ? styles.banned : styles.active}`}>
          {isBanned ? "Заблокирован" : "Активен"}
        </span>
      </td>
      <td>
        {!isMe && user.role !== "owner" && (
          <div className={styles.actions}>
            {isBanned ? (
              <Button size="sm" variant="ghost" onClick={onUnban}>Разбанить</Button>
            ) : (
              <Button size="sm" variant="danger" onClick={onBan}>Бан</Button>
            )}
            {isOwner && !isBanned && user.role !== "owner" && !(currentRole === "moderator" && user.role === "moderator") && (
              <select
                className={styles.roleSelect}
                value={user.role}
                onChange={(e) => onRoleChange(e.target.value as UserRole)}
              >
                <option value="member">Участник</option>
                <option value="moderator">Модератор</option>
              </select>
            )}
          </div>
        )}
        {isMe && <span className={styles.meTag}>Это вы</span>}
      </td>
    </tr>
  );
}
