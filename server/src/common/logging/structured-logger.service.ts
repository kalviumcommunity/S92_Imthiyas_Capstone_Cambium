import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';

export type LogSeverity = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

export interface StructuredLogInput {
  severity?: LogSeverity;
  operation: string;
  requestId?: string;
  traceId?: string;
  actorId?: string;
  durationMs?: number;
  errorCategory?: string;
  message?: string;
  context?: Record<string, any>;
}

const SENSITIVE_KEY_PATTERN =
  /^(password|passwordhash|refreshtoken|token|accesstoken|secret|clientsecret|apikey|xapikey|authorization|cookie|setcookie|sessionid|documentsnippet|messages|content|abstract|text|rawprompt|email|phone|address|connectionstring|databaseurl|redisurl|alertwebhookurl|cronkey|cambiumcronkey|xcambiumcronkey|secretaccesskey|audithmacsecret|webhookurl|dsn|privatekey)$/i;

@Injectable()
export class StructuredLoggerService {
  private readonly serviceName = 'cambium-api';
  private readonly environment = process.env.NODE_ENV || 'development';

  scrubString(raw: string): string {
    if (!raw) return '';
    return raw
      .slice(0, 2000)
      .replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, 'postgresql://[REDACTED_DSN]')
      .replace(/rediss?:\/\/[^\s'"]+/gi, 'redis://[REDACTED_DSN]')
      .replace(/(?:https?|mysql|mongodb(?:\+srv)?|amqps?):\/\/[^:\s'"@]+:[^\s'"@]+@[^\s'"]+/gi, '[REDACTED_URL_CREDENTIALS]')
      .replace(/Bearer\s+[^\s'",;]+/gi, 'Bearer [REDACTED_TOKEN]')
      .replace(/Basic\s+[A-Za-z0-9+/=]{6,}/gi, 'Basic [REDACTED_TOKEN]')
      .replace(/(?:Set-)?Cookie:\s*[^\r\n]+/gi, 'Cookie: [REDACTED]')
      .replace(/([?&](?:key|token|api_key|apiKey|access_token|secret|password)=)[^&\s'"]+/gi, '$1[REDACTED]')
      .replace(/AIza[0-9A-Za-z-_]{20,}/g, '[REDACTED_API_KEY]')
      .replace(/\b(?:sk-[A-Za-z0-9_-]{16,}|re_[A-Za-z0-9_]{16,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]+)\b/g, '[REDACTED_SECRET]')
      .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[REDACTED_JWT]')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
      .slice(0, 500);
  }

  scrubObject(input: Record<string, any> | undefined, depth = 0): Record<string, any> | undefined {
    if (!input || typeof input !== 'object' || depth > 3) return undefined;
    if (input instanceof Error) {
      return {
        name: input.name,
        message: this.scrubString(input.message || ''),
        ...(input.stack ? { stack: this.scrubString(input.stack.split('\n').slice(0, 3).join(' | ')) } : {}),
      };
    }
    const output: Record<string, any> = {};
    for (const [k, v] of Object.entries(input)) {
      const normalizedKey = k.replace(/[_-]/g, '');
      if (SENSITIVE_KEY_PATTERN.test(normalizedKey)) {
        output[k] = '[REDACTED]';
      } else if (typeof v === 'string') {
        output[k] = this.scrubString(v);
      } else if (typeof v === 'number' || typeof v === 'boolean' || v === null) {
        output[k] = v;
      } else if (v instanceof Error) {
        output[k] = this.scrubObject(v, depth + 1);
      } else if (Array.isArray(v)) {
        output[k] = `[Array(${v.length})]`;
      } else if (typeof v === 'object') {
        output[k] = this.scrubObject(v, depth + 1) ?? '[Object]';
      }
    }
    return output;
  }

  pseudonymizeActor(actorId?: string): string | undefined {
    if (!actorId) return undefined;
    return createHash('sha256').update(`cambium-actor:${actorId}`).digest('hex').slice(0, 16);
  }

  formatEntry(input: StructuredLogInput) {
    return {
      timestamp: new Date().toISOString(),
      severity: input.severity || 'INFO',
      service: this.serviceName,
      env: this.environment,
      operation: input.operation,
      ...(input.requestId ? { requestId: input.requestId } : {}),
      ...(input.traceId ? { traceId: input.traceId } : {}),
      ...(input.actorId ? { safeActorHash: this.pseudonymizeActor(input.actorId) } : {}),
      ...(typeof input.durationMs === 'number' ? { durationMs: input.durationMs } : {}),
      ...(input.errorCategory ? { errorCategory: input.errorCategory } : {}),
      ...(input.message ? { message: this.scrubString(input.message) } : {}),
      ...(input.context ? { context: this.scrubObject(input.context) } : {}),
    };
  }

  emit(input: StructuredLogInput): Record<string, any> {
    const entry = this.formatEntry(input);
    if (process.env.NODE_ENV !== 'test') {
      const line = JSON.stringify(entry);
      if (entry.severity === 'ERROR') console.error(line);
      else if (entry.severity === 'WARN') console.warn(line);
      else console.log(line);
    }
    return entry;
  }
}
