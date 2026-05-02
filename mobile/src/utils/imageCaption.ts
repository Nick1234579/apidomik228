/**
 * Image-with-caption encoding/decoding.
 *
 * To send a photo with a caption as a SINGLE message bubble (Telegram-style)
 * without backend changes, we encode the optional caption directly into the
 * `content` field of an image message using an invisible separator marker.
 *
 * Format: `<imageUrl>⁣cap⁣<captionText>`
 * If no caption is present, content is just the URL (backwards compatible).
 */

const SEP = '⁣'; // INVISIBLE SEPARATOR (U+2063)
const CAP_MARKER = `${SEP}cap${SEP}`;

export interface ImageContent {
  url: string;
  caption: string | null;
}

/**
 * Combine an image URL with an optional caption into a single content string.
 */
export function encodeImageWithCaption(url: string, caption?: string | null): string {
  const trimmed = caption?.trim();
  if (!trimmed) return url;
  return `${url}${CAP_MARKER}${trimmed}`;
}

/**
 * Parse an image message's content into url + optional caption.
 */
export function parseImageContent(content: string): ImageContent {
  if (!content) return { url: '', caption: null };
  const idx = content.indexOf(CAP_MARKER);
  if (idx === -1) return { url: content, caption: null };
  return {
    url: content.slice(0, idx),
    caption: content.slice(idx + CAP_MARKER.length) || null,
  };
}
