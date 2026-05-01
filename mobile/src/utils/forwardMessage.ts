/**
 * Forward message encoding/decoding.
 *
 * We encode forwarding metadata directly in the message content using
 * invisible separator characters (⁣) so the backend doesn't need
 * any changes. The mobile client parses them back out for display.
 *
 * Format: ⁣fwd⁣SenderName⁣originalType⁣originalContent
 */

const SEP = '⁣'; // INVISIBLE SEPARATOR – won't be typed by users
const FWD_PREFIX = `${SEP}fwd${SEP}`;

export interface ForwardedInfo {
  from: string;          // sender name
  originalType: 'text' | 'image';
  content: string;       // original text or image URL
}

/**
 * Encode a forwarded message into a content string.
 */
export function encodeForward(
  senderName: string,
  originalContent: string,
  originalType: 'text' | 'image' = 'text',
): string {
  return `${FWD_PREFIX}${senderName}${SEP}${originalType}${SEP}${originalContent}`;
}

/**
 * Try to parse forwarded-message metadata from content.
 * Returns null if the message is not a forward.
 */
export function parseForward(content: string): ForwardedInfo | null {
  if (!content.startsWith(FWD_PREFIX)) return null;

  const rest = content.slice(FWD_PREFIX.length);
  const idx1 = rest.indexOf(SEP);
  if (idx1 === -1) return null;

  const from = rest.slice(0, idx1);
  const afterName = rest.slice(idx1 + 1);
  const idx2 = afterName.indexOf(SEP);
  if (idx2 === -1) return null;

  const originalType = afterName.slice(0, idx2) as 'text' | 'image';
  const originalContent = afterName.slice(idx2 + 1);

  if (!from || !originalContent) return null;

  return { from, originalType, content: originalContent };
}
