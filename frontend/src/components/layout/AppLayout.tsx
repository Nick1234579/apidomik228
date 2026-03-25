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
    { to: "/", icon: "beehive", label: "Общий чат", exact: true, chatId: GROUP_CHAT_ID },
    { to: "/users", icon: "🐝", label: "Участники" },
    { to: "/profile", icon: "honeycomb", label: "Мой профиль" },
    ...(user.role === "owner" || user.role === "moderator"
      ? [{ to: "/admin", icon: "honey-dipper", label: "Модерация" }]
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
                <span className={styles.navIcon}>
                  {item.icon === "beehive" ? (
                    <svg width="20" height="20" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
                      {/* Улей — корпус */}
                      <rect x="80" y="120" width="220" height="300" rx="12" fill="#c47a2a"/>
                      <rect x="90" y="130" width="200" height="68" rx="8" fill="#b56920"/>
                      <rect x="90" y="206" width="200" height="68" rx="8" fill="#b56920"/>
                      <rect x="90" y="282" width="200" height="68" rx="8" fill="#b56920"/>
                      <rect x="90" y="358" width="200" height="52" rx="8" fill="#b56920"/>
                      {/* Ручки */}
                      <rect x="160" y="155" width="60" height="14" rx="7" fill="#8b5e3c"/>
                      <rect x="160" y="231" width="60" height="14" rx="7" fill="#8b5e3c"/>
                      <rect x="160" y="307" width="60" height="14" rx="7" fill="#8b5e3c"/>
                      <rect x="160" y="375" width="60" height="14" rx="7" fill="#8b5e3c"/>
                      {/* Крыша */}
                      <polygon points="190,40 60,120 320,120" fill="#f0c8a0"/>
                      <circle cx="190" cy="80" r="14" fill="#d4956a"/>
                      {/* Ножки */}
                      <rect x="100" y="420" width="16" height="30" rx="4" fill="#6b4226"/>
                      <rect x="264" y="420" width="16" height="30" rx="4" fill="#6b4226"/>
                      {/* Соты справа */}
                      <polygon points="380,280 410,263 440,280 440,314 410,331 380,314" fill="#f5a623" stroke="#2d2d2d" strokeWidth="10"/>
                      <polygon points="380,280 410,263 440,280 440,314 410,331 380,314" fill="none" stroke="#2d2d2d" strokeWidth="10"/>
                      <polygon points="395,290 410,282 425,290 425,305 410,313 395,305" fill="#fdd044"/>
                      <polygon points="430,330 460,313 490,330 490,364 460,381 430,364" fill="#e8941a" stroke="#2d2d2d" strokeWidth="10"/>
                      <polygon points="445,340 460,332 475,340 475,355 460,363 445,355" fill="#fdd044"/>
                      <polygon points="350,340 380,323 410,340 410,374 380,391 350,374" fill="#e8941a" stroke="#2d2d2d" strokeWidth="10"/>
                      <polygon points="365,350 380,342 395,350 395,365 380,373 365,365" fill="#fdd044"/>
                      {/* Сигнал Wi-Fi */}
                      <path d="M360,120 Q380,90 400,120" fill="none" stroke="#2d2d2d" strokeWidth="10" strokeLinecap="round"/>
                      <path d="M345,100 Q380,60 415,100" fill="none" stroke="#2d2d2d" strokeWidth="10" strokeLinecap="round"/>
                    </svg>
                  ) : item.icon === "honeycomb" ? (
                    <svg width="20" height="20" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
                      <polygon points="50,2 93,27 93,73 50,98 7,73 7,27" fill="#e8941a"/>
                      <polygon points="50,12 83,32 83,68 50,88 17,68 17,32" fill="#f5b731"/>
                      <polygon points="50,22 73,37 73,63 50,78 27,63 27,37" fill="#fdd044"/>
                      <ellipse cx="40" cy="40" rx="6" ry="10" fill="#fde08a" opacity="0.6" transform="rotate(-20 40 40)"/>
                    </svg>
                  ) : item.icon === "honey-dipper" ? (
                    <svg width="20" height="20" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
                      <line x1="100" y1="412" x2="240" y2="272" stroke="#f0c08a" strokeWidth="38" strokeLinecap="round"/>
                      <g transform="translate(300,195) rotate(-45)">
                        <rect x="-55" y="-90" width="110" height="36" rx="18" fill="#f5cd5e" stroke="#2d2d2d" strokeWidth="12"/>
                        <rect x="-55" y="-45" width="110" height="36" rx="18" fill="#f0b93e" stroke="#2d2d2d" strokeWidth="12"/>
                        <rect x="-55" y="0" width="110" height="36" rx="18" fill="#f5cd5e" stroke="#2d2d2d" strokeWidth="12"/>
                        <rect x="-55" y="45" width="110" height="36" rx="18" fill="#f0b93e" stroke="#2d2d2d" strokeWidth="12"/>
                      </g>
                    </svg>
                  ) : item.icon}
                </span>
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
                    <span className={styles.navIcon} style={{ display: "inline-flex", alignItems: "center" }}>
                      <svg width="20" height="20" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <polygon points="50,2 61,8 61,20 50,26 39,20 39,8" fill="#FFD700" stroke="#333" strokeWidth="2.5"/>
                        <polygon points="30,14 41,20 41,32 30,38 19,32 19,20" fill="#FFC107" stroke="#333" strokeWidth="2.5"/>
                        <polygon points="70,14 81,20 81,32 70,38 59,32 59,20" fill="#FFB300" stroke="#333" strokeWidth="2.5"/>
                        <polygon points="50,26 61,32 61,44 50,50 39,44 39,32" fill="#FFD700" stroke="#333" strokeWidth="2.5"/>
                        <polygon points="30,38 41,44 41,56 30,62 19,56 19,44" fill="#FFC107" stroke="#333" strokeWidth="2.5"/>
                        <polygon points="70,38 81,44 81,56 70,62 59,56 59,44" fill="#FFB300" stroke="#333" strokeWidth="2.5"/>
                        <polygon points="50,50 61,56 61,68 50,74 39,68 39,56" fill="#FFD700" stroke="#333" strokeWidth="2.5"/>
                      </svg>
                    </span>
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
              maxHeight: "85dvh", overflowY: "auto",
              paddingTop: "max(24px, env(safe-area-inset-top, 24px))",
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
                border: "1px solid var(--color-border)", fontSize: 16,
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
