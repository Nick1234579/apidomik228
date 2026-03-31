import { useState } from "react";
import { Link } from "react-router-dom";
import { useRegister } from "@/hooks/useAuth";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import styles from "./AuthPage.module.css";

export default function RegisterPage() {
  const register = useRegister();
  const [form, setForm] = useState({
    email: "",
    password: "",
    firstName: "",
    lastName: "",
  });
  const [agreed, setAgreed] = useState(false);

  const set = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    register.mutate(form);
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
          <h2 className={styles.formTitle}>Создать аккаунт</h2>

          <div className={styles.row}>
            <Input
              variant="auth"
              label="Имя"
              placeholder="Иван"
              value={form.firstName}
              onChange={set("firstName")}
              required
              autoComplete="given-name"
            />
            <Input
              variant="auth"
              label="Фамилия"
              placeholder="Пчелов"
              value={form.lastName}
              onChange={set("lastName")}
              required
              autoComplete="family-name"
            />
          </div>

          <Input
            variant="auth"
            label="Email"
            type="email"
            placeholder="bee@example.com"
            value={form.email}
            onChange={set("email")}
            required
            autoComplete="email"
          />
          <Input
            variant="auth"
            label="Пароль"
            type="password"
            placeholder="Минимум 8 символов"
            value={form.password}
            onChange={set("password")}
            required
            minLength={8}
            autoComplete="new-password"
          />

          <label className={styles.checkbox}>
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>
              Я соглашаюсь с{" "}
              <a href="/terms.html" target="_blank" rel="noopener noreferrer">условиями использования</a>
              {" "}и{" "}
              <a href="/privacy.html" target="_blank" rel="noopener noreferrer">политикой конфиденциальности</a>
            </span>
          </label>

          <Button type="submit" variant="navy" fullWidth loading={register.isPending} disabled={!agreed}>
            Зарегистрироваться
          </Button>

          <p className={styles.switchLink}>
            Уже есть аккаунт?{" "}
            <Link to="/login">Войти</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
