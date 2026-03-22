import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { api } from "@/api/client";
import styles from "./AuthPage.module.css";

export default function RecoveryPage() {
  const [form, setForm] = useState({ recoveryKey: "", email: "", newPassword: "" });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    try {
      const data = await api.post<{ message: string }>("/auth/recovery", form);
      setResult({ ok: true, message: data.message ?? "Пароль сброшен!" });
    } catch (err: any) {
      setResult({ ok: false, message: err.message ?? "Ошибка" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.logo}>
          <div className={styles.logoStickerFrame}>
            <span style={{ fontSize: 64 }}>🔑</span>
          </div>
          <h1 className={styles.logoTitle}>Восстановление доступа</h1>
        </div>

        <form onSubmit={handleSubmit} className={styles.form}>
          <h2 className={styles.formTitle}>Сброс пароля</h2>

          <Input
            variant="auth"
            label="Ключ восстановления"
            type="password"
            placeholder="Секретный ключ из .env"
            value={form.recoveryKey}
            onChange={(e) => setForm((f) => ({ ...f, recoveryKey: e.target.value }))}
            required
          />
          <Input
            variant="auth"
            label="Email аккаунта"
            type="email"
            placeholder="bee@example.com"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            required
            autoComplete="email"
          />
          <Input
            variant="auth"
            label="Новый пароль"
            type="password"
            placeholder="Минимум 6 символов"
            value={form.newPassword}
            onChange={(e) => setForm((f) => ({ ...f, newPassword: e.target.value }))}
            required
            autoComplete="new-password"
          />

          {result && (
            <div style={{
              padding: "10px 14px", borderRadius: 8, fontSize: 14,
              background: result.ok ? "#e8f5e9" : "#ffebee",
              color: result.ok ? "#2e7d32" : "#c62828",
            }}>
              {result.message}
            </div>
          )}

          <Button type="submit" variant="navy" fullWidth loading={loading}>
            Сбросить пароль
          </Button>

          <p className={styles.switchLink}>
            <Link to="/login">Вернуться ко входу</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
