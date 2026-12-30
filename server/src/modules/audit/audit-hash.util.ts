import { createHash, timingSafeEqual } from 'crypto';

export const AUDIT_GENESIS_HASH =
  '0000000000000000000000000000000000000000000000000000000000000000';

export const AUDIT_HASH_VERSION_V2 = 2;

export const AUDIT_CHAIN_LOCK_ID = 72819401;

export interface AuditHashV2Input {
  previousHash: string;
  timestampIso: string;
  action: string;
  entityName: string;
  entityId: string;
  userId?: string | null;
  organizationId?: string | null;
  payload: unknown;
}

/**
 * Deterministic recursive JSON serializer immune to PostgreSQL JSONB key reordering.
 * - Sorts object keys lexicographically
 * - Omits undefined/function/symbol object properties (matches JSON.stringify semantics)
 * - Preserves array element order (normalizing undefined items to null)
 * - Normalizes Date instances to UTC ISO-8601 strings
 * - Normalizes NaN / Infinity to null
 */
export function canonicalizeJson(value: unknown): string {
  if (value === null || value === undefined) {
    return 'null';
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? JSON.stringify(value) : 'null';
  }
  if (typeof value === 'bigint') {
    return JSON.stringify(value.toString());
  }
  if (typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? 'null' : JSON.stringify(value.toISOString());
  }
  if (Array.isArray(value)) {
    const items = value.map((item) => (item === undefined ? 'null' : canonicalizeJson(item)));
    return `[${items.join(',')}]`;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const sortedKeys = Object.keys(obj).sort();
    const parts: string[] = [];
    for (const key of sortedKeys) {
      const propVal = obj[key];
      if (propVal === undefined || typeof propVal === 'function' || typeof propVal === 'symbol') {
        continue;
      }
      parts.push(`${JSON.stringify(key)}:${canonicalizeJson(propVal)}`);
    }
    return `{${parts.join(',')}}`;
  }
  return 'null';
}

export function normalizeAuditTimestampIso(raw: Date | string): string {
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) {
      throw new Error('Invalid audit record Date timestamp');
    }
    return raw.toISOString();
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Invalid audit record string timestamp');
  }
  return parsed.toISOString();
}

/**
 * Computes canonical v2 SHA-256 record hash using a canonical JSON array preimage.
 * Eliminates delimiter injection (e.g., embedded newlines) and null vs "" ambiguity.
 */
export function computeAuditHashV2(input: AuditHashV2Input): string {
  const preimage = canonicalizeJson([
    'v2',
    String(input.previousHash ?? '').toLowerCase(),
    normalizeAuditTimestampIso(input.timestampIso),
    String(input.action ?? ''),
    String(input.entityName ?? ''),
    String(input.entityId ?? ''),
    input.userId ?? null,
    input.organizationId ?? null,
    input.payload ?? {},
  ]);

  return createHash('sha256').update(preimage, 'utf8').digest('hex');
}

/**
 * Constant-time comparison of two lowercase/uppercase hex SHA-256 digests.
 */
export function timingSafeHexEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (!/^[0-9a-f]{64}$/i.test(a) || !/^[0-9a-f]{64}$/i.test(b)) return false;
  const bufA = Buffer.from(a.toLowerCase(), 'hex');
  const bufB = Buffer.from(b.toLowerCase(), 'hex');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export type AuditRecordVerificationOutcome =
  | 'VERIFIED_V2'
  | 'VERIFIED_LEGACY'
  | 'LEGACY_UNVERIFIABLE_PAYLOAD'
  | 'PAYLOAD_MISMATCH';

export interface VerifiableAuditRecord {
  id: string;
  chainSeq?: string | number | null;
  entityName: string;
  entityId: string;
  action: string;
  userId?: string | null;
  organizationId?: string | null;
  hashVersion?: number | null;
  payload: unknown;
  previousHash: string;
  currentHash: string;
  createdAt: Date | string;
}

/**
 * Verifies a single audit record's own hash against its stored payload and metadata.
 * - hashVersion === 2: MUST exactly match computeAuditHashV2(); mismatch -> PAYLOAD_MISMATCH.
 * - Legacy rows (hashVersion null or 1): attempts reconstructable pre-v2 formulas honestly;
 *   if exact historical preimage was never persisted, returns LEGACY_UNVERIFIABLE_PAYLOAD.
 */
export function verifyAuditRecordHash(
  record: VerifiableAuditRecord,
): AuditRecordVerificationOutcome {
  if (record.hashVersion === AUDIT_HASH_VERSION_V2) {
    try {
      const expected = computeAuditHashV2({
        previousHash: record.previousHash,
        timestampIso: normalizeAuditTimestampIso(record.createdAt),
        action: record.action,
        entityName: record.entityName,
        entityId: record.entityId,
        userId: record.userId ?? null,
        organizationId: record.organizationId ?? null,
        payload: record.payload,
      });
      return timingSafeHexEqual(expected, record.currentHash)
        ? 'VERIFIED_V2'
        : 'PAYLOAD_MISMATCH';
    } catch {
      return 'PAYLOAD_MISMATCH';
    }
  }

  try {
    const tsIso = normalizeAuditTimestampIso(record.createdAt);
    const payloadObj =
      record.payload && typeof record.payload === 'object'
        ? (record.payload as Record<string, unknown>)
        : {};

    const billingCandidate = createHash('sha256')
      .update(`${record.previousHash}||${JSON.stringify(payloadObj)}||${tsIso}`, 'utf8')
      .digest('hex');
    if (timingSafeHexEqual(billingCandidate, record.currentHash)) {
      return 'VERIFIED_LEGACY';
    }

    if (payloadObj.path !== undefined && payloadObj.sample !== undefined) {
      const interceptorCandidate = createHash('sha256')
        .update(
          record.previousHash +
            JSON.stringify({ path: payloadObj.path, payload: payloadObj.sample }) +
            tsIso,
          'utf8',
        )
        .digest('hex');
      if (timingSafeHexEqual(interceptorCandidate, record.currentHash)) {
        return 'VERIFIED_LEGACY';
      }
    }
  } catch {
    // Fall through to honest unverifiable classification
  }

  return 'LEGACY_UNVERIFIABLE_PAYLOAD';
}

/**
 * Extracts a sanitized resource entity name from an API path, stripping /api/v1/ or /api/
 * and removing ASCII control characters.
 */
export function extractAuditEntityName(rawPath: string): string {
  const cleanPath = String(rawPath || '')
    .split('?')[0]
    .replace(/[\u0000-\u001F\u007F]/g, '');
  const segments = cleanPath.split('/').filter(Boolean);
  if (segments.length === 0) return 'system_resource';
  let idx = 0;
  if (segments[idx] === 'api') idx++;
  if (segments[idx] && /^v\d+$/i.test(segments[idx])) idx++;
  return (segments[idx] || 'system_resource').slice(0, 100);
}
