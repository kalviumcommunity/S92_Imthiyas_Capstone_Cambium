export interface RedisTlsConfig {
  rejectUnauthorized: boolean;
  ca?: string;
}

/**
 * Shared Redis TLS configuration builder (EW-106) used consistently by
 * RedisService, QueueService, and RedisIoAdapter when connecting via rediss://.
 * Pins REDIS_TLS_CA when provided and enforces certificate validation when
 * REDIS_TLS_REJECT_UNAUTHORIZED=true or a CA certificate is supplied.
 */
export function buildRedisTlsOptions(redisUrl?: string): { tls?: RedisTlsConfig } {
  if (!redisUrl || !redisUrl.startsWith('rediss://')) {
    return {};
  }
  const isProd = process.env.NODE_ENV === 'production';
  const caRaw = process.env.REDIS_TLS_CA?.trim();
  const ca = caRaw ? caRaw.replace(/\\n/g, '\n') : undefined;
  const rejectUnauthorized = isProd
    ? true
    : process.env.REDIS_TLS_REJECT_UNAUTHORIZED === 'false'
      ? false
      : true;

  return {
    tls: {
      rejectUnauthorized,
      ...(ca ? { ca } : {}),
    },
  };
}
