// Renders message text with clickable URLs
const URL_REGEX = /(https?:\/\/[^\s<>"]+)/g;

interface MessageTextProps {
  text: string;
}

export function MessageText({ text }: MessageTextProps) {
  const parts = text.split(URL_REGEX);
  return (
    <span style={{ wordBreak: "break-word", overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>
      {parts.map((part, i) => {
        if (URL_REGEX.test(part)) {
          URL_REGEX.lastIndex = 0;
          return (
            <a
              key={i}
              href={part}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--color-honey-dark)", textDecoration: "underline" }}
              onClick={(e) => e.stopPropagation()}
            >
              {part}
            </a>
          );
        }
        return part;
      })}
    </span>
  );
}
