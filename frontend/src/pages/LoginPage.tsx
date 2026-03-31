import { useState } from "react";
import { Link } from "react-router-dom";
import { useLogin } from "@/hooks/useAuth";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import styles from "./AuthPage.module.css";

export default function LoginPage() {
  const login = useLogin();
  const [form, setForm] = useState({ email: "", password: "" });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    login.mutate(form);
  };

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.logo}>
          <div className={styles.logoStickerFrame}>
            <img src="/brand/login-hero.png" alt="Мессенджер Сообщества" className={styles.logoImg} />
          </div>
          <h1 className={styles.logoTitle}>Мессенджер Сообщества</h1>
        </div>

        <form onSubmit={handleSubmit} className={styles.form}>
          <h2 className={styles.formTitle}>Войти в аккаунт</h2>

          <Input
            variant="auth"
            label="Email"
            type="email"
            placeholder="bee@example.com"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            required
            autoComplete="email"
          />
          <Input
            variant="auth"
            label="Пароль"
            type="password"
            placeholder="••••••••"
            value={form.password}
            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            required
            autoComplete="current-password"
          />

          <Button type="submit" variant="navy" fullWidth loading={login.isPending}>
            Войти
          </Button>

          <p className={styles.switchLink}>
            Нет аккаунта?{" "}
            <Link to="/register">Зарегистрироваться</Link>
          </p>
          <p className={styles.switchLink}>
            <Link to="/recovery">Забыли пароль?</Link>
          </p>
          <p className={styles.legalLinks}>
            <a href="/privacy.html" target="_blank" rel="noopener noreferrer">Политика конфиденциальности</a>
            {" | "}
            <a href="/terms.html" target="_blank" rel="noopener noreferrer">Условия использования</a>
          </p>
        </form>
      </div>
    </div>
  );
}
