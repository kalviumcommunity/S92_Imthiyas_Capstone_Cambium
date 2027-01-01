import { Injectable, Logger, Optional } from '@nestjs/common';
import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { ActiveAlert } from './alert-evaluator.service';
import { StructuredLoggerService } from '../../common/logging/structured-logger.service';
import {
  isBlockedInternalHostname,
  isPrivateOrReservedIp,
  normalizeHostnameForSsrf,
} from '../../common/security/ssrf-validator';

export interface AlertDispatchResult {
  sent: number;
  suppressed: number;
  failed: number;
}

export type AlertLookupFn = (hostname: string) => Promise<Array<{ address: string }>>;

export function validateAlertWebhookUrl(
  rawUrl: string,
  isProduction = process.env.NODE_ENV === 'production',
): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (isProduction && parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const h = normalizeHostnameForSsrf(parsed.hostname);
    if (isBlockedInternalHostname(h)) {
      return null;
    }
    if (isIP(h) && isPrivateOrReservedIp(h)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function parseCooldownMs(raw?: string): number {
  const parsed = Number.parseInt(raw || '1800000', 10);
  if (!Number.isFinite(parsed) || parsed < 60_000) return 60_000;
  return parsed;
}

/**
 * Deduplicated, zero-cost alert webhook dispatcher (compatible with Slack, Discord,
 * ntfy.sh, or any generic HTTPS endpoint via `ALERT_WEBHOOK_URL`).
 * Enforces SSRF IP validation (including DNS resolution and redirect denial),
 * bounded concurrency, response body draining, and safe cooldown hygiene.
 */
@Injectable()
export class AlertNotifierService {
  private readonly logger = new Logger(AlertNotifierService.name);
  private readonly lastSentAt = new Map<string, number>();
  private readonly cooldownMs = parseCooldownMs(process.env.ALERT_COOLDOWN_MS);
  private readonly maxConcurrentDispatches = 4;

  constructor(@Optional() private readonly structuredLogger?: StructuredLoggerService) {}

  private pruneCooldownCache(now: number) {
    if (this.lastSentAt.size <= 200) return;
    const cutoff = now - this.cooldownMs * 2;
    for (const [k, ts] of this.lastSentAt.entries()) {
      if (ts < cutoff) this.lastSentAt.delete(k);
    }
  }

  private async verifyResolvedHostSafe(parsed: URL, lookup: AlertLookupFn): Promise<boolean> {
    const hostname = normalizeHostnameForSsrf(parsed.hostname);
    if (isIP(hostname)) {
      return !isPrivateOrReservedIp(hostname);
    }
    try {
      const records = await lookup(hostname);
      if (!records || records.length === 0) return false;
      return records.every((rec) => !isPrivateOrReservedIp(rec.address));
    } catch {
      return false;
    }
  }

  async dispatchAlerts(
    alerts: ActiveAlert[],
    options?: { webhookUrl?: string; nowMs?: number; lookup?: AlertLookupFn },
  ): Promise<AlertDispatchResult> {
    const now = options?.nowMs ?? Date.now();
    this.pruneCooldownCache(now);
    const webhookRaw = (options?.webhookUrl ?? process.env.ALERT_WEBHOOK_URL ?? '').trim();
    const result: AlertDispatchResult = { sent: 0, suppressed: 0, failed: 0 };

    if (!alerts.length) return result;

    const toSend: ActiveAlert[] = [];
    for (const alert of alerts) {
      if (alert.severity === 'INFO') {
        result.suppressed += 1;
        continue;
      }
      const key = `${alert.id}:${alert.severity}`;
      const prev = this.lastSentAt.get(key) || 0;
      if (now - prev < this.cooldownMs) {
        result.suppressed += 1;
        continue;
      }
      toSend.push(alert);
    }

    if (toSend.length === 0) return result;

    // Case 1: ALERT_WEBHOOK_URL is intentionally unset -> structured log sink only.
    if (!webhookRaw) {
      for (const a of toSend) {
        this.structuredLogger?.emit({
          severity: a.severity === 'CRITICAL' ? 'ERROR' : 'WARN',
          operation: 'alert.fired',
          errorCategory: a.id,
          message: `${a.title}: ${a.summary} (${a.metricValue} vs ${a.threshold})`,
          context: { runbookId: a.runbookId, severity: a.severity },
        });
        this.lastSentAt.set(`${a.id}:${a.severity}`, now);
      }
      return result;
    }

    // Case 2: ALERT_WEBHOOK_URL is configured -> validate strictly (never poison cooldown on block).
    const validatedUrl = validateAlertWebhookUrl(webhookRaw);
    const lookupFn: AlertLookupFn =
      options?.lookup ?? ((hostname) => dnsLookup(hostname, { all: true }));
    const hostSafe = validatedUrl ? await this.verifyResolvedHostSafe(validatedUrl, lookupFn) : false;

    if (!validatedUrl || !hostSafe) {
      this.structuredLogger?.emit({
        severity: 'ERROR',
        operation: 'alert.webhook_blocked',
        errorCategory: 'ALERT_WEBHOOK_URL_BLOCKED',
        message: 'Configured ALERT_WEBHOOK_URL failed URL/SSRF validation; refusing to dispatch.',
        context: { alertCount: toSend.length },
      });
      result.failed = toSend.length;
      return result;
    }

    const sendOne = async (alert: ActiveAlert): Promise<'sent' | 'failed'> => {
      const payload = {
        service: 'cambium-api',
        environment: process.env.NODE_ENV || 'development',
        alertId: alert.id,
        severity: alert.severity,
        title: alert.title,
        summary: alert.summary,
        metricValue: alert.metricValue,
        threshold: alert.threshold,
        runbookId: alert.runbookId,
        timestamp: new Date(now).toISOString(),
      };
      let res: Response | undefined;
      try {
        res = await fetch(validatedUrl.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          this.lastSentAt.set(`${alert.id}:${alert.severity}`, now);
          return 'sent';
        }
        this.logger.warn(`Alert webhook returned HTTP ${res.status} for ${alert.id}`);
        return 'failed';
      } catch (err: any) {
        this.logger.warn(`Alert webhook dispatch failed for ${alert.id}: ${err?.message}`);
        return 'failed';
      } finally {
        await res?.body?.cancel?.().catch(() => {});
      }
    };

    for (let i = 0; i < toSend.length; i += this.maxConcurrentDispatches) {
      const chunk = toSend.slice(i, i + this.maxConcurrentDispatches);
      const outcomes = await Promise.allSettled(chunk.map((alert) => sendOne(alert)));
      for (const outcome of outcomes) {
        if (outcome.status === 'fulfilled' && outcome.value === 'sent') {
          result.sent += 1;
        } else {
          result.failed += 1;
        }
      }
    }

    return result;
  }
}
