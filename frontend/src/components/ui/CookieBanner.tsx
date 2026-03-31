import { useState, useEffect } from "react";

const STORAGE_KEY = "apidome-cookies-accepted";

export function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem(STORAGE_KEY)) {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  const accept = () => {
    localStorage.setItem(STORAGE_KEY, "1");
    setVisible(false);
  };

  const decline = () => {
    localStorage.setItem(STORAGE_KEY, "0");
    setVisible(false);
  };

  return (
    <div style={styles.banner}>
      <p style={styles.text}>
        Мы используем cookie-файлы и аналогичные технологии для обеспечения работы сайта.
        Подробнее в{" "}
        <a href="/privacy.html" target="_blank" rel="noopener noreferrer" style={styles.link}>
          политике конфиденциальности
        </a>.
      </p>
      <div style={styles.buttons}>
        <button onClick={accept} style={styles.acceptBtn}>Принять</button>
        <button onClick={decline} style={styles.declineBtn}>Отклонить</button>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  banner: {
    position: "fixed",
    bottom: 0,
    left: 0,
    right: 0,
    background: "#1a237e",
    color: "#fff",
    padding: "16px 24px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "16px",
    zIndex: 9999,
    flexWrap: "wrap",
    boxShadow: "0 -4px 20px rgba(0,0,0,0.2)",
  },
  text: {
    margin: 0,
    fontSize: "14px",
    lineHeight: "1.5",
    flex: 1,
    minWidth: "200px",
  },
  link: {
    color: "#FFEB3B",
    textDecoration: "underline",
  },
  buttons: {
    display: "flex",
    gap: "10px",
    flexShrink: 0,
  },
  acceptBtn: {
    background: "#FFEB3B",
    color: "#1a237e",
    border: "none",
    borderRadius: "8px",
    padding: "10px 24px",
    fontSize: "14px",
    fontWeight: 700,
    cursor: "pointer",
  },
  declineBtn: {
    background: "transparent",
    color: "#fff",
    border: "1px solid rgba(255,255,255,0.4)",
    borderRadius: "8px",
    padding: "10px 24px",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
  },
};
