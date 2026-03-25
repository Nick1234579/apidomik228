import { useLayoutEffect, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import styles from "./StickerPicker.module.css";

const STICKERS = [
  { src: "/brand/sticker1.jpg", label: "На здоровье!" },
  { src: "/brand/sticker2.jpg", label: "Выздоравливайте!" },
  { src: "/brand/sticker3.jpg", label: "Заказ принят, спасибо!" },
  { src: "/brand/sticker4.jpg", label: "Спокойной ночи!" },
  { src: "/brand/sticker7.jpg", label: "Появятся вопросы — пишите!" },
  { src: "/brand/sticker8.jpg", label: "Дозаказ принят, спасибо!" },
  { src: "/brand/sticker9.jpg", label: "Пчёлка на цветке" },
  { src: "/brand/sticker11.jpg", label: "Пчёлка с сердечками" },
  { src: "/brand/sticker12.jpg", label: "Искренне благодарю!" },
];

const PANEL_W = 280;
const VIEW_MARGIN = 8;
const GAP_ABOVE_BTN = 8;

interface StickerPickerProps {
  anchorRef: RefObject<HTMLElement | null>;
  onSelect: (src: string) => void;
  onClose: () => void;
}

export function StickerPicker({ anchorRef, onSelect, onClose }: StickerPickerProps) {
  const [pos, setPos] = useState({ left: VIEW_MARGIN, bottom: 88 });

  useLayoutEffect(() => {
    const el = anchorRef.current;
    if (!el) return;

    const update = () => {
      const r = el.getBoundingClientRect();
      const left = Math.max(
        VIEW_MARGIN,
        Math.min(r.left, window.innerWidth - PANEL_W - VIEW_MARGIN),
      );
      const bottom = window.innerHeight - r.top + GAP_ABOVE_BTN;
      setPos({ left, bottom });
    };

    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [anchorRef]);

  return createPortal(
    <>
      <div className={styles.backdrop} onClick={onClose} aria-hidden />
      <div
        className={styles.panel}
        style={{ left: pos.left, bottom: pos.bottom }}
        role="dialog"
        aria-label="Стикеры"
      >
        <div className={styles.header}>
          <span>🐝 Стикеры</span>
          <button type="button" className={styles.closeBtn} onClick={onClose}>✕</button>
        </div>
        <div className={styles.grid}>
          {STICKERS.map((s) => (
            <button
              key={s.src}
              type="button"
              className={styles.item}
              onClick={() => { onSelect(s.src); onClose(); }}
              title={s.label}
            >
              <img src={s.src} alt={s.label} className={styles.img} />
            </button>
          ))}
        </div>
      </div>
    </>,
    document.body,
  );
}
