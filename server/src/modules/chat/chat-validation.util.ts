export const CHAT_UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const MAX_CHAT_ATTACHMENTS = 10;
export const MAX_CHAT_ATTACHMENT_LENGTH = 1000;

/**
 * Validates that a chat attachment URI uses only `https://` or an internal `/api/` path.
 * Blocks `javascript:`, `data:`, `vbscript:`, `http://`, protocol-relative `//`, etc.
 */
export function isSafeChatAttachment(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_CHAT_ATTACHMENT_LENGTH) return false;
  if (/^https:\/\//i.test(trimmed)) return true;
  if (trimmed.startsWith('/api/') && !trimmed.startsWith('//')) return true;
  return false;
}

export function sanitizeChatAttachments(
  raw: unknown,
  limit = MAX_CHAT_ATTACHMENTS,
): { safe: string[]; rejected: string[] } {
  if (!Array.isArray(raw)) {
    return { safe: [], rejected: [] };
  }
  const safe: string[] = [];
  const rejected: string[] = [];
  for (const item of raw.slice(0, limit)) {
    if (isSafeChatAttachment(item)) {
      safe.push(item.trim());
    } else {
      rejected.push(String(item ?? '').slice(0, 120));
    }
  }
  return { safe, rejected };
}

export function parseDmRoom(
  roomId: string,
  userId: string,
): { isDm: boolean; allowed: boolean; participants: string[]; recipientId?: string } {
  if (!roomId.startsWith('dm:')) {
    return { isDm: false, allowed: false, participants: [] };
  }
  const participants = roomId
    .slice(3)
    .split('__')
    .map((p) => p.trim())
    .filter(Boolean);
  if (participants.length !== 2 || !participants.includes(userId)) {
    return { isDm: true, allowed: false, participants };
  }
  const recipientId = participants.find((p) => p !== userId);
  return { isDm: true, allowed: true, participants, recipientId };
}
