import type { ButtonHTMLAttributes, ReactNode } from "react";
import styles from "./Button.module.css";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "navy";
  size?: "sm" | "md" | "lg" | "icon";
  fullWidth?: boolean;
  loading?: boolean;
  children: ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  fullWidth,
  loading,
  disabled,
  children,
  className = "",
  ...props
}: ButtonProps) {
  const cls = [
    styles.btn,
    styles[variant],
    size !== "md" ? styles[size] : "",
    fullWidth ? styles.full : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button {...props} className={cls} disabled={disabled || loading}>
      {loading ? <span className={styles.spinner} /> : children}
    </button>
  );
}
