import { useState, useRef, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import dayjs from "dayjs";
import "dayjs/locale/ru";
import { usersApi } from "@/api/users";
import { api } from "@/api/client";
import { compressImage } from "@/utils/compressImage";
import { useAuthStore } from "@/stores/authStore";
import { AppLayout } from "@/components/layout/AppLayout";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { ROLE_EMOJI, ROLE_LABELS } from "@/types";
import styles from "./ProfilePage.module.css";

dayjs.locale("ru");

export default function ProfilePage() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [editing, setEditing] = useState(false);
  const [deleteStep, setDeleteStep] = useState(0); // 0=нет, 1=первое подтверждение, 2=финальное
  const [form, setForm] = useState({
    firstName: user?.firstName ?? "",
    lastName: user?.lastName ?? "",
    bio: user?.bio ?? "",
  });

  // Обновляем форму если данные пользователя изменились
  useEffect(() => {
    if (user && !editing) {
      setForm({ firstName: user.firstName, lastName: user.lastName, bio: user.bio ?? "" });
    }
  }, [user, editing]);

  const qc = useQueryClient();
  const push = usePushNotifications();
  const logout = useAuthStore((s) => s.logout);

  const deleteMutation = useMutation({
    mutationFn: () => api.delete("/auth/account"),
    onSuccess: () => {
      toast.success("Аккаунт удалён");
      logout();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateMutation = useMutation({
    mutationFn: usersApi.updateProfile,
    onSuccess: (updated) => {
      toast.success("Профиль сохранён");
      if (user) setUser({ ...user, ...updated });
      qc.invalidateQueries({ queryKey: ["me"] });
      setEditing(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const avatarMutation = useMutation({
    mutationFn: async (file: File) => {
      // Аватарки: 512px, качество 0.95, сжимаем всё > 500 КБ
      const compressed = await compressImage(file, 512, 0.95, 500 * 1024);
      return usersApi.uploadAvatar(compressed);
    },
    onSuccess: ({ avatarUrl }) => {
      toast.success("Аватар обновлён");
      if (user) setUser({ ...user, avatarUrl });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!user) return null;

  return (
    <AppLayout>
      <div className={styles.page}>
        <div className={styles.card}>
          <div className={styles.avatarSection}>
            <div className={styles.avatarWrap}>
              <Avatar
                src={user.avatarUrl}
                firstName={user.firstName}
                lastName={user.lastName}
                size="xl"
              />
              <button
                className={styles.avatarEditBtn}
                onClick={() => fileInputRef.current?.click()}
                title="Изменить фото"
              >
                📷
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) avatarMutation.mutate(file);
                  e.target.value = "";
                }}
              />
            </div>

            <div>
              <h2 className={styles.name}>
                {ROLE_EMOJI[user.role]} {user.firstName} {user.lastName}
              </h2>
              <div className={styles.roleBadge}>{ROLE_LABELS[user.role]}</div>
            </div>
          </div>

          {/* Push уведомления */}
          {push.supported && (
            <div className={styles.section}>
              <div className={styles.sectionHeader}>
                <h3>🔔 Уведомления</h3>
                {push.permission === "granted" && push.subscribed ? (
                  <Button size="sm" variant="ghost" onClick={push.unsubscribe}>
                    Отключить
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => {
                      if (push.permission === "denied") {
                        toast("Уведомления заблокированы браузером.\nНажмите на ⓘ слева от адреса сайта → Настройки сайта → Уведомления → Разрешить, затем обновите страницу", {
                          icon: "🔔",
                          duration: 6000,
                          id: "push-denied",
                        });
                      } else {
                        push.subscribe();
                      }
                    }}
                  >
                    🔔 Включить уведомления
                  </Button>
                )}
              </div>
              <p style={{ fontSize: 13, color: "var(--color-text-muted)", margin: "4px 0 0" }}>
                {push.permission === "granted" && push.subscribed
                  ? "✅ Уведомления включены — вы получите сообщение даже когда приложение закрыто"
                  : push.permission === "denied"
                    ? "⚠️ Уведомления заблокированы — нажмите ⓘ слева от адреса → Настройки сайта → Разрешить"
                    : "Получайте уведомления о новых сообщениях"}
              </p>
            </div>
          )}

          <div className={styles.section}>
            <div className={styles.sectionHeader}>
              <h3>Личные данные</h3>
              {!editing ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setEditing(true)}
                >
                  ✏️ Редактировать
                </Button>
              ) : (
                <div style={{ display: "flex", gap: 8 }}>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditing(false)}
                  >
                    Отмена
                  </Button>
                  <Button
                    size="sm"
                    loading={updateMutation.isPending}
                    onClick={() => updateMutation.mutate(form)}
                  >
                    Сохранить
                  </Button>
                </div>
              )}
            </div>

            {editing ? (
              <div className={styles.editForm}>
                <div className={styles.row}>
                  <Input
                    label="Имя"
                    value={form.firstName}
                    onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))}
                  />
                  <Input
                    label="Фамилия"
                    value={form.lastName}
                    onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))}
                  />
                </div>
                <div>
                  <label className={styles.textareaLabel}>О себе</label>
                  <textarea
                    className={styles.textarea}
                    value={form.bio}
                    onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
                    placeholder="О себе..."
                    maxLength={500}
                    rows={3}
                  />
                </div>
              </div>
            ) : (
              <div className={styles.infoGrid}>
                <div className={styles.infoItem}>
                  <span className={styles.infoLabel}>Email</span>
                  <span className={styles.infoValue}>{user.email}</span>
                </div>
                <div className={styles.infoItem}>
                  <span className={styles.infoLabel}>Имя</span>
                  <span className={styles.infoValue}>{user.firstName} {user.lastName}</span>
                </div>
                {(user as any).createdAt && (
                  <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>В сообществе с</span>
                    <span className={styles.infoValue}>
                      {dayjs((user as any).createdAt).format("D MMMM YYYY")}
                    </span>
                  </div>
                )}
                {user.bio && (
                  <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>О себе</span>
                    <span className={styles.infoValue}>{user.bio}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Удаление аккаунта — не для владельца */}
          {user.role !== "owner" && (
            <div className={styles.section} style={{ borderTop: "1px solid var(--color-border)", paddingTop: 16 }}>
              {deleteStep === 0 && (
                <button
                  onClick={() => setDeleteStep(1)}
                  style={{
                    background: "#e53935", color: "#fff", border: "none",
                    borderRadius: 8, padding: "10px 20px", fontSize: 14,
                    fontWeight: 600, cursor: "pointer", width: "100%",
                  }}
                >
                  Удалить аккаунт
                </button>
              )}
              {deleteStep === 1 && (
                <div style={{
                  background: "#fff3f3", borderRadius: 10, padding: 16,
                  border: "1px solid #e53935", textAlign: "center",
                }}>
                  <p style={{ fontSize: 14, fontWeight: 600, marginBottom: 8, color: "#c62828" }}>
                    Вы уверены? Это действие нельзя отменить.
                  </p>
                  <p style={{ fontSize: 13, color: "#555", marginBottom: 12 }}>
                    Ваш аккаунт будет удалён, все сессии завершены.
                  </p>
                  <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                    <button
                      onClick={() => setDeleteStep(0)}
                      style={{
                        background: "#eee", border: "none", borderRadius: 8,
                        padding: "8px 20px", fontSize: 14, cursor: "pointer",
                      }}
                    >
                      Отмена
                    </button>
                    <button
                      onClick={() => setDeleteStep(2)}
                      style={{
                        background: "#e53935", color: "#fff", border: "none",
                        borderRadius: 8, padding: "8px 20px", fontSize: 14,
                        fontWeight: 600, cursor: "pointer",
                      }}
                    >
                      Да, удалить
                    </button>
                  </div>
                </div>
              )}
              {deleteStep === 2 && (
                <div style={{
                  background: "#ffebee", borderRadius: 10, padding: 16,
                  border: "2px solid #c62828", textAlign: "center",
                }}>
                  <p style={{ fontSize: 15, fontWeight: 700, marginBottom: 8, color: "#b71c1c" }}>
                    ПОСЛЕДНЕЕ ПРЕДУПРЕЖДЕНИЕ
                  </p>
                  <p style={{ fontSize: 13, color: "#555", marginBottom: 12 }}>
                    Аккаунт будет удалён навсегда. Вы точно хотите продолжить?
                  </p>
                  <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                    <button
                      onClick={() => setDeleteStep(0)}
                      style={{
                        background: "#eee", border: "none", borderRadius: 8,
                        padding: "8px 20px", fontSize: 14, cursor: "pointer",
                      }}
                    >
                      Нет, оставить
                    </button>
                    <button
                      onClick={() => deleteMutation.mutate()}
                      disabled={deleteMutation.isPending}
                      style={{
                        background: "#b71c1c", color: "#fff", border: "none",
                        borderRadius: 8, padding: "8px 20px", fontSize: 14,
                        fontWeight: 700, cursor: "pointer",
                        opacity: deleteMutation.isPending ? 0.6 : 1,
                      }}
                    >
                      {deleteMutation.isPending ? "Удаление..." : "Удалить навсегда"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
