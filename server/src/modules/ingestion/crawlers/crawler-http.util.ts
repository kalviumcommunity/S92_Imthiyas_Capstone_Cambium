import type { Logger } from '@nestjs/common';
import { validateSafeExternalUrl } from '../../../common/security/ssrf-validator';

const RETRIABLE_STATUSES = new Set([429, 502, 503, 504]);

export interface CrawlerFetchOptions {
  timeoutMs?: number;
  maxRetries?: number;
  logger?: Logger;
  source?: string;
}

/**
 * Validates that an external link uses an explicit http: or https: scheme.
 * Blocks javascript:, data:, file:, and malformed URLs before persisting.
 */
export function sanitizeHttpUrl(rawUrl: string | undefined | null, fallbackUrl: string): string {
  const candidate = (rawUrl || '').trim();
  if (!candidate) return fallbackUrl;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // invalid URL falls back safely
  }
  return fallbackUrl;
}

/**
 * Bounded fetch wrapper with exponential backoff, jitter, and Retry-After handling for 429.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  options: CrawlerFetchOptions = {},
): Promise<Response | null> {
  try {
    await validateSafeExternalUrl(url, { allowHttp: false, resolveDns: false });
  } catch (err: any) {
    options.logger?.warn?.(
      `[${options.source || 'crawler'}] Blocked unsafe outbound URL: ${err?.message || 'invalid URL'}`,
    );
    return null;
  }

  const timeoutMs = options.timeoutMs ?? 4500;
  const maxRetries = options.maxRetries ?? 2;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (response.ok) return response;

      if (RETRIABLE_STATUSES.has(response.status) && attempt < maxRetries) {
        const retryAfterHeader = response.headers?.get?.('retry-after');
        let delayMs = 200 * Math.pow(2, attempt) + Math.floor(Math.random() * 150);
        if (retryAfterHeader) {
          const secs = Number(retryAfterHeader);
          if (Number.isFinite(secs) && secs > 0) {
            delayMs = Math.min(secs * 1000, 5000);
          }
        }
        options.logger?.warn?.(
          `[${options.source || 'crawler'}] HTTP ${response.status} on attempt ${attempt + 1}; retrying in ${delayMs}ms`,
        );
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }

      return response;
    } catch (err: any) {
      clearTimeout(timer);
      if (attempt < maxRetries) {
        const delayMs = 200 * Math.pow(2, attempt) + Math.floor(Math.random() * 150);
        options.logger?.warn?.(
          `[${options.source || 'crawler'}] Network error (${err?.message || 'unknown'}) on attempt ${attempt + 1}; retrying in ${delayMs}ms`,
        );
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      options.logger?.warn?.(
        `[${options.source || 'crawler'}] Request exhausted retries: ${err?.message || 'unknown'}`,
      );
      return null;
    }
  }
  return null;
}
