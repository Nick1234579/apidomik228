import styles from "./Avatar.module.css";

interface AvatarProps {
  src?: string | null;
  firstName: string;
  lastName: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  online?: boolean;
}

function getInitials(first: string, last: string) {
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
}

function getColor(name: string) {
  const colors = [
    "#f5a623", "#e67e22", "#e74c3c", "#9b59b6",
    "#3498db", "#2ecc71", "#1abc9c", "#f39c12",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length] ?? "#f5a623";
}

export function Avatar({ src, firstName, lastName, size = "md", online }: AvatarProps) {
  const initials = getInitials(firstName, lastName);
  const color = getColor(firstName + lastName);

  return (
    <div className={`${styles.wrapper} ${styles[size]}`}>
      {src ? (
        <img
          src={src}
          alt={`${firstName} ${lastName}`}
          className={styles.img}
        />
      ) : (
        <div className={styles.placeholder} style={{ background: color }}>
          {initials}
        </div>
      )}
      {online !== undefined && (
        <span className={`${styles.dot} ${online ? styles.online : styles.offline}`} />
      )}
    </div>
  );
}
