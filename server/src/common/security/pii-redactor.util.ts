/**
 * Redacts common PII and credential patterns before dispatching text to external LLM or embedding APIs.
 */
export function redactPiiForExternalLlm(text: string): string {
  if (!text) return '';
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/AIza[0-9A-Za-z-_]{20,}/g, '[REDACTED_API_KEY]')
    .replace(
      /\b(?:sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]+)\b/g,
      '[REDACTED_SECRET]',
    )
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_SSN]')
    .replace(/\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g, '[REDACTED_PHONE]');
}

/**
 * Strips raw dangerous HTML tags/handlers, javascript:/data: markdown links, and external
 * markdown image beacons from untrusted LLM output before persisting or returning to clients.
 */
export function sanitizeLlmMarkdownOutput(text: string): string {
  if (!text) return '';
  return text
    // Strip script/style/iframe/object/embed blocks and their contents
    .replace(/<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    // Strip standalone dangerous/unclosed HTML tags
    .replace(/<\/?(?:script|style|iframe|object|embed|svg|math|form|input|link|meta)\b[^>]*>/gi, '')
    // Neutralize external markdown image beacons ![alt](https://...) to prevent zero-click exfiltration
    .replace(/!\[([^\]]*)\]\(\s*https?:\/\/[^)\s]+\s*\)/gi, '[$1: external image blocked]')
    // Neutralize dangerous markdown link URIs (javascript:, data:, vbscript:)
    .replace(/\[([^\]]+)\]\(\s*(?:javascript|data|vbscript):[^)]*\)/gi, '$1');
}
