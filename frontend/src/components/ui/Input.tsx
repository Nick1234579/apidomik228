import type { InputHTMLAttributes } from "react";
import styles from "./Input.module.css";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  /** Страницы входа/регистрации: тёмно-синие подписи, жёлтый фон полей */
  variant?: "default" | "auth";
}

export function Input({ label, error, className = "", id, variant = "default", ...props }: InputProps) {
  const inputId = id ?? label?.toLowerCase().replace(/\s+/g, "-");
  const wrapClass = variant === "auth" ? `${styles.wrapper} ${styles.auth}` : styles.wrapper;

  return (
    <div className={wrapClass}>
      {label && (
        <label htmlFor={inputId} className={styles.label}>
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={[styles.input, error ? styles.error : "", className].join(" ")}
        {...props}
      />
      {error && <span className={styles.errorMsg}>{error}</span>}
    </div>
  );
}
