import { useLayoutEffect, useMemo, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import styles from "./EmojiPicker.module.css";

/** Набор эмодзи для чата (графемы через Segmenter) */
const EMOJI_SOURCE =
  "🥰😁🤔🤣😂🧡🩷💚💜👋👍👌🙏👀🦋🐝💐🌸🌹🌺🌻🌼🌷🌱🪴🌲🌳🌴🌾🌿☘️🍀🍁🍂🍃🪾🍊🍋🍎🍏🍒🍓🍵🫖🍯🎄🎉🎈✨🎊🎁⛸️⛳️🎯🖼️🎨🛷🏖️🏝️🏡🏠🚲🚖🚙⛵️⏰🛎️☀️🌞⭐️🌟🌈❄️☃️🔥⛱️🌧️🌦️🌤️☁️🔔📣🎶🎼🎵🥁🎹☎️💡🔎🔍📗📙📘📚✏️🖍️📌📎🔑🗝️⚖️✅✳️✴️❎✔️❌❗️‼️⁉️❓🔴🟠🟡🟢🔵🟣🟥🟧🟨🟩🟦🟪🔶🔷🔸🔹🔺💠🔆🔅📈📉📊🗒️🕰️⏱️🎀";

function splitEmojiString(s: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const seg = new Intl.Segmenter("ru", { granularity: "grapheme" });
    return [...seg.segment(s)]
      .map((x) => x.segment)
      .filter((g) => /\S/u.test(g));
  }
  return Array.from(s);
}

const PANEL_W = 336;
const VIEW_MARGIN = 8;
const GAP_ABOVE_BTN = 8;

interface EmojiPickerProps {
  anchorRef: RefObject<HTMLElement | null>;
  onSelect: (emoji: string) => void;
  onClose: () => void;
}

export function EmojiPicker({ anchorRef, onSelect, onClose }: EmojiPickerProps) {
  const emojis = useMemo(() => splitEmojiString(EMOJI_SOURCE), []);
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
        aria-label="Эмодзи"
      >
        <div className={styles.header}>
          <span>😊 Эмодзи</span>
          <button type="button" className={styles.closeBtn} onClick={onClose}>
            ✕
          </button>
        </div>
        <div className={styles.grid}>
          {emojis.map((emoji, index) => (
            <button
              key={`${index}-${emoji}`}
              type="button"
              className={styles.cell}
              onClick={() => {
                onSelect(emoji);
                onClose();
              }}
              title={emoji}
            >
              <span className={styles.emoji} aria-hidden>
                {emoji}
              </span>
            </button>
          ))}
        </div>
      </div>
    </>,
    document.body,
  );
}
