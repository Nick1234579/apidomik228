import { useState, useEffect } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useAuthStore } from "@/stores/authStore";
import { useLogout } from "@/hooks/useAuth";
import { useThemeStore } from "@/stores/themeStore";
import { useWebSocket } from "@/hooks/useWebSocket";
import { Avatar } from "@/components/ui/Avatar";
import { api } from "@/api/client";
import { ROLE_EMOJI, GROUP_CHAT_ID } from "@/types";
import type { User, UserRole, WsEvent, SidebarChat } from "@/types";
import styles from "./AppLayout.module.css";

function UnreadBadge({ count }: { count: number }) {
  if (!count) return null;
  return <span className={styles.badge}>{count > 99 ? "99+" : count}</span>;
}

interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const user = useAuthStore((s) => s.user);
  const logout = useLogout();
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [selectedMembers, setSelectedMembers] = useState<Set<string>>(new Set());
  const { theme, toggle } = useThemeStore();

  // При переходе в /chat/... — сразу перезагружаем список чатов (покрывает все случаи)
  useEffect(() => {
    if (location.pathname.startsWith("/chat/")) {
      qc.refetchQueries({ queryKey: ["chats"] });
      qc.refetchQueries({ queryKey: ["unread"] });
    }
  }, [location.pathname]);

  // При новом сообщении в ЛС через WS — тоже обновляем
  useWebSocket({
    onEvent: (event: WsEvent) => {
      if (event.type === "message:new" && event.payload.chatId !== GROUP_CHAT_ID) {
        qc.refetchQueries({ queryKey: ["chats"] });
        qc.refetchQueries({ queryKey: ["unread"] });
      }
    },
  });

  const { data: allChats = [] } = useQuery<SidebarChat[]>({
    queryKey: ["chats"],
    queryFn: () => api.get<SidebarChat[]>("/chats"),
    enabled: !!user,
    refetchInterval: 15000,
  });

  const directChats = allChats.filter((c) => c.kind === "direct");
  const groupChats = allChats.filter((c) => c.kind === "group");

  // Список пользователей для модалки создания группы
  const { data: allUsers = [] } = useQuery<User[]>({
    queryKey: ["users"],
    queryFn: () => api.get<User[]>("/users"),
    enabled: showNewGroup,
  });

  const createGroupMutation = useMutation({
    mutationFn: (params: { name: string; memberIds: string[] }) =>
      api.post<{ chatId: string }>("/chats", params),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["chats"] });
      setShowNewGroup(false);
      setGroupName("");
      setSelectedMembers(new Set());
      toast.success("Группа создана");
      navigate(`/chat/${data.chatId}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const { data: unread = {} } = useQuery<Record<string, number>>({
    queryKey: ["unread"],
    queryFn: () => api.get<Record<string, number>>("/messages/unread"),
    enabled: !!user,
    refetchInterval: 10000,
  });

  const totalUnread = Object.values(unread).reduce((s, n) => s + n, 0);

  useEffect(() => {
    if (totalUnread > 0) {
      document.title = `(${totalUnread}) Апи-Домик`;
    } else {
      document.title = "Апи-Домик 🐝";
    }
  }, [totalUnread]);

  if (!user) return null;

  const roleEmoji = ROLE_EMOJI[user.role];

  const groupUnread = unread[GROUP_CHAT_ID] ?? 0;

  const navItems = [
    { to: "/", icon: "💬", label: "Общий чат", exact: true, chatId: GROUP_CHAT_ID },
    { to: "/users", icon: "🐝", label: "Участники" },
    { to: "/profile", icon: "👤", label: "Мой профиль" },
    ...(user.role === "owner" || user.role === "moderator"
      ? [{ to: "/admin", icon: "🛡️", label: "Модерация" }]
      : []),
  ];

  return (
    <div className={styles.layout}>
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className={styles.mobileOverlay}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`${styles.sidebar} ${sidebarOpen ? styles.open : ""} ${collapsed ? styles.collapsed : ""}`}>
        <div className={styles.sidebarHeader}>
          <span className={styles.sidebarLogo}>🐝</span>
          <span className={styles.sidebarTitle}>Апи-Домик</span>
          <button
            className={styles.collapseBtn}
            onClick={() => setCollapsed(v => !v)}
            title={collapsed ? "Развернуть" : "Свернуть"}
          >
            {collapsed ? "▶" : "◀"}
          </button>
        </div>

        <nav className={styles.nav}>
          {navItems.map((item) => {
            const itemUnread = (item as any).chatId ? (unread[(item as any).chatId] ?? 0) : 0;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                className={({ isActive }) =>
                  `${styles.navItem} ${isActive ? styles.active : ""}`
                }
                onClick={() => setSidebarOpen(false)}
              >
                <span className={styles.navIcon}>{item.icon}</span>
                {item.label}
                <UnreadBadge count={itemUnread} />
              </NavLink>
            );
          })}

          {/* Группы */}
          {(groupChats.length > 0 || user.role === "owner" || user.role === "moderator") && (
            <>
              <div className={styles.navSection} style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span>Группы</span>
                {(user.role === "owner" || user.role === "moderator") && (
                  <button
                    onClick={() => setShowNewGroup(true)}
                    style={{
                      background: "var(--color-honey)",
                      border: "none",
                      cursor: "pointer",
                      fontSize: 22,
                      color: "#fff",
                      padding: "2px 10px",
                      lineHeight: "28px",
                      fontWeight: 700,
                      borderRadius: 8,
                    }}
                    title="Новая группа"
                  >+</button>
                )}
              </div>
              {groupChats.map((g) => (
                <div key={g.chatId} style={{ display: "flex", alignItems: "center" }}>
                  <NavLink
                    to={`/chat/${g.chatId}`}
                    className={({ isActive }) =>
                      `${styles.navItem} ${isActive ? styles.active : ""}`
                    }
                    onClick={() => setSidebarOpen(false)}
                    style={{ flex: 1 }}
                  >
                    <span className={styles.navIcon}>👥</span>
                    <span className={styles.dmName}>{g.groupName}</span>
                    <UnreadBadge count={unread[g.chatId] ?? 0} />
                  </NavLink>
                  {(user.role === "owner" || user.role === "moderator") && (
                    <button
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (!confirm(`Удалить группу «${g.groupName}»? Все сообщения будут потеряны.`)) return;
                        try {
                          await api.delete(`/chats/${g.chatId}`);
                          qc.invalidateQueries({ queryKey: ["chats"] });
                          toast.success("Группа удалена");
                          if (location.pathname === `/chat/${g.chatId}`) navigate("/");
                        } catch (err: any) {
                          toast.error(err.message ?? "Ошибка");
                        }
                      }}
                      title="Удалить группу"
                      style={{
                        background: "none", border: "none", cursor: "pointer",
                        color: "var(--color-text-muted)", fontSize: 20, padding: "6px 8px",
                        lineHeight: 1, opacity: 0.6, flexShrink: 0,
                      }}
                      onMouseEnter={(e) => { (e.target as HTMLElement).style.opacity = "1"; (e.target as HTMLElement).style.color = "#e53935"; }}
                      onMouseLeave={(e) => { (e.target as HTMLElement).style.opacity = "0.5"; (e.target as HTMLElement).style.color = "var(--color-text-muted)"; }}
                    >🗑</button>
                  )}
                </div>
              ))}
            </>
          )}

          {/* Личные сообщения */}
          {directChats.length > 0 && (
            <>
              <div className={styles.navSection}>Личные сообщения</div>
              {directChats.map((dm) => (
                <div key={dm.chatId} style={{ display: "flex", alignItems: "center" }}>
                  <NavLink
                    to={`/chat/${dm.chatId}`}
                    className={({ isActive }) =>
                      `${styles.navItem} ${isActive ? styles.active : ""}`
                    }
                    onClick={() => setSidebarOpen(false)}
                    style={{ flex: 1 }}
                  >
                    <Avatar
                      src={dm.avatarUrl ?? undefined}
                      firstName={dm.firstName ?? ""}
                      lastName={dm.lastName ?? ""}
                      size="sm"
                    />
                    <span className={styles.dmName}>{dm.firstName} {dm.lastName}</span>
                    <UnreadBadge count={unread[dm.chatId] ?? 0} />
                  </NavLink>
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (!confirm(`Удалить переписку с ${dm.firstName} ${dm.lastName}?`)) return;
                      try {
                        await api.delete(`/chats/${dm.chatId}/leave`);
                        qc.invalidateQueries({ queryKey: ["chats"] });
                        toast.success("Чат удалён");
                        if (location.pathname === `/chat/${dm.chatId}`) navigate("/");
                      } catch (err: any) {
                        toast.error(err.message ?? "Ошибка");
                      }
                    }}
                    title="Удалить переписку"
                    style={{
                      background: "none", border: "none", cursor: "pointer",
                      color: "var(--color-text-muted)", fontSize: 20, padding: "6px 8px",
                      lineHeight: 1, opacity: 0.6, flexShrink: 0,
                    }}
                    onMouseEnter={(e) => { (e.target as HTMLElement).style.opacity = "1"; (e.target as HTMLElement).style.color = "#e53935"; }}
                    onMouseLeave={(e) => { (e.target as HTMLElement).style.opacity = "0.5"; (e.target as HTMLElement).style.color = "var(--color-text-muted)"; }}
                  >🗑</button>
                </div>
              ))}
            </>
          )}

          <button
            className={styles.navItem}
            onClick={toggle}
            style={{ marginTop: "auto" }}
          >
            <span className={styles.navIcon}>{theme === "dark" ? "☀️" : "🌙"}</span>
            {theme === "dark" ? "Светлая тема" : "Тёмная тема"}
          </button>

          <button
            className={styles.navItem}
            onClick={() => logout.mutate()}
          >
            <span className={styles.navIcon}>🚪</span>
            Выйти
          </button>
        </nav>

        <div className={styles.sidebarUser}>
          <Avatar
            src={user.avatarUrl}
            firstName={user.firstName}
            lastName={user.lastName}
            size="sm"
          />
          <div className={styles.sidebarUserInfo}>
            <div className={styles.sidebarUserName}>
              {roleEmoji} {user.firstName} {user.lastName}
            </div>
            <div className={styles.sidebarUserRole}>{user.email}</div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className={styles.main}>
        {/* Мобильный хедер */}
        <div className={styles.mobileHeader}>
          <button className={styles.menuBtn} onClick={() => setSidebarOpen(true)}>☰</button>
          <span className={styles.mobileTitle}>🐝 Апи-Домик</span>
          <Avatar src={user.avatarUrl} firstName={user.firstName} lastName={user.lastName} size="sm" />
        </div>
        {children}
      </main>

      {/* Модалка создания группы */}
      {showNewGroup && (
        <div
          style={{
            position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
            zIndex: 500, display: "flex", alignItems: "center", justifyContent: "center",
          }}
          onClick={() => setShowNewGroup(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "var(--color-bg-panel)", borderRadius: 12,
              padding: 24, width: 340, maxWidth: "90vw",
              boxShadow: "0 8px 32px rgba(0,0,0,0.2)",
            }}
          >
            <h3 style={{ margin: "0 0 16px", fontSize: 18 }}>Новая группа</h3>
            <input
              autoFocus
              placeholder="Название группы"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && groupName.trim()) createGroupMutation.mutate({ name: groupName.trim(), memberIds: [...selectedMembers] });
              }}
              style={{
                width: "100%", padding: "10px 12px", borderRadius: 8,
                border: "1px solid var(--color-border)", fontSize: 14,
                background: "var(--color-bg-input)", color: "var(--color-text)",
                boxSizing: "border-box",
              }}
            />
            {/* Список участников */}
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "var(--color-text-muted)", marginBottom: 6 }}>
                Добавить участников:
              </div>
              <div style={{
                maxHeight: 200, overflowY: "auto", border: "1px solid var(--color-border)",
                borderRadius: 8, padding: 4,
              }}>
                {allUsers
                  .filter((u) => u.id !== user.id && u.status !== "banned")
                  .map((u) => (
                    <label
                      key={u.id}
                      style={{
                        display: "flex", alignItems: "center", gap: 8,
                        padding: "6px 8px", borderRadius: 6, cursor: "pointer",
                        background: selectedMembers.has(u.id) ? "var(--color-honey-light, #fff3cd)" : "transparent",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selectedMembers.has(u.id)}
                        onChange={() => {
                          setSelectedMembers((prev) => {
                            const next = new Set(prev);
                            if (next.has(u.id)) next.delete(u.id);
                            else next.add(u.id);
                            return next;
                          });
                        }}
                        style={{ accentColor: "var(--color-honey)" }}
                      />
                      <Avatar src={u.avatarUrl ?? undefined} firstName={u.firstName} lastName={u.lastName} size="sm" />
                      <span style={{ fontSize: 14 }}>
                        {ROLE_EMOJI[u.role]} {u.firstName} {u.lastName}
                      </span>
                    </label>
                  ))}
              </div>
              {selectedMembers.size > 0 && (
                <div style={{ fontSize: 12, color: "var(--color-text-muted)", marginTop: 4 }}>
                  Выбрано: {selectedMembers.size}
                </div>
              )}
            </div>

            <div style={{ display: "flex", gap: 8, marginTop: 16, justifyContent: "flex-end" }}>
              <button
                onClick={() => { setShowNewGroup(false); setGroupName(""); setSelectedMembers(new Set()); }}
                style={{
                  padding: "8px 16px", borderRadius: 8, border: "1px solid var(--color-border)",
                  background: "none", cursor: "pointer", color: "var(--color-text)", fontSize: 14,
                }}
              >Отмена</button>
              <button
                onClick={() => groupName.trim() && createGroupMutation.mutate({ name: groupName.trim(), memberIds: [...selectedMembers] })}
                disabled={!groupName.trim() || createGroupMutation.isPending}
                style={{
                  padding: "8px 16px", borderRadius: 8, border: "none",
                  background: "var(--color-honey)", color: "#fff", cursor: "pointer",
                  fontWeight: 600, fontSize: 14, opacity: groupName.trim() ? 1 : 0.5,
                }}
              >{createGroupMutation.isPending ? "..." : "Создать"}</button>
            </div>
          </div>
        </div>
      )}

      {/* Нижняя навигация на мобильных */}
      <nav className={styles.bottomNav}>
        <NavLink to="/" end className={({ isActive }) => `${styles.bottomItem} ${isActive ? styles.bottomActive : ""}`}>
          <span>💬</span><span className={styles.bottomLabel}>Чат</span>
        </NavLink>
        <NavLink to="/users" className={({ isActive }) => `${styles.bottomItem} ${isActive ? styles.bottomActive : ""}`}>
          <span>🐝</span><span className={styles.bottomLabel}>Участники</span>
        </NavLink>
        <NavLink to="/profile" className={({ isActive }) => `${styles.bottomItem} ${isActive ? styles.bottomActive : ""}`}>
          <span>👤</span><span className={styles.bottomLabel}>Профиль</span>
        </NavLink>
        {(user.role === "owner" || user.role === "moderator") && (
          <NavLink to="/admin" className={({ isActive }) => `${styles.bottomItem} ${isActive ? styles.bottomActive : ""}`}>
            <span>🛡️</span><span className={styles.bottomLabel}>Админ</span>
          </NavLink>
        )}
      </nav>
    </div>
  );
}
