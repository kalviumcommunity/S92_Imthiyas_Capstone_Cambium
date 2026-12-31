import { validateAlertWebhookUrl } from '../modules/analytics/alert-notifier.service';

export interface EnvValidationResult {
  valid: boolean;
  environment: string;
  errors: string[];
  warnings: string[];
}

const PLACEHOLDER_PATTERN =
  /replace_with|change_this|your_live_|example|changeme|dev_secret|ci_test/i;
const SHA256_HEX_PATTERN = /^[a-f0-9]{64}$/i;

/**
 * Validates required runtime configuration without logging secret values.
 * Fails fast in production when critical security or database settings are missing.
 */
export function validateStartupEnvironment(
  env: NodeJS.ProcessEnv = process.env,
): EnvValidationResult {
  const environment = env.NODE_ENV || 'development';
  const isProd = environment === 'production';
  const errors: string[] = [];
  const warnings: string[] = [];

  const checkSecret = (name: string, minLength: number) => {
    const val = env[name];
    if (!val || val.trim().length === 0) {
      if (isProd) {
        errors.push(`Missing required production environment variable: ${name}`);
      } else {
        warnings.push(`${name} is unset in ${environment} mode`);
      }
      return;
    }

    if (isProd && PLACEHOLDER_PATTERN.test(val)) {
      errors.push(`${name} appears to contain an example/placeholder value in production`);
    } else if (isProd && val.trim().length < minLength) {
      errors.push(`${name} must be at least ${minLength} characters in production`);
    }
  };

  checkSecret('JWT_SECRET', 32);
  checkSecret('JWT_REFRESH_SECRET', 32);
  checkSecret('AUDIT_HMAC_SECRET', 32);

  if (env.TOTP_ENCRYPTION_KEY && env.TOTP_ENCRYPTION_KEY.trim().length > 0) {
    if (isProd && PLACEHOLDER_PATTERN.test(env.TOTP_ENCRYPTION_KEY)) {
      errors.push('TOTP_ENCRYPTION_KEY appears to contain an example/placeholder value in production');
    } else if (isProd && env.TOTP_ENCRYPTION_KEY.trim().length < 32) {
      errors.push('TOTP_ENCRYPTION_KEY must be at least 32 characters in production');
    }
  } else if (isProd) {
    warnings.push('TOTP_ENCRYPTION_KEY is unset in production; TOTP secret encryption currently falls back to JWT_SECRET');
  }

  if (env.CRON_API_KEY && env.CRON_API_KEY.trim().length > 0) {
    if (PLACEHOLDER_PATTERN.test(env.CRON_API_KEY)) {
      errors.push('CRON_API_KEY appears to contain an example/placeholder value');
    } else if (env.CRON_API_KEY.trim().length < 32) {
      errors.push('CRON_API_KEY must be at least 32 characters');
    }
  }

  if (env.CRON_API_KEY_SHA256 && env.CRON_API_KEY_SHA256.trim().length > 0) {
    const parts = env.CRON_API_KEY_SHA256.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0 || parts.some((p) => !SHA256_HEX_PATTERN.test(p))) {
      errors.push('CRON_API_KEY_SHA256 must be a comma-separated list of 64-character hex SHA-256 digests');
    }
  }

  if (isProd && !env.CRON_API_KEY?.trim() && !env.CRON_API_KEY_SHA256?.trim()) {
    warnings.push('Neither CRON_API_KEY nor CRON_API_KEY_SHA256 is set in production; scheduled archive endpoint requires SuperAdmin JWT');
  }

  if (env.ALERT_WEBHOOK_URL && env.ALERT_WEBHOOK_URL.trim().length > 0) {
    if (!validateAlertWebhookUrl(env.ALERT_WEBHOOK_URL, isProd)) {
      errors.push('ALERT_WEBHOOK_URL must be a valid non-internal URL (https:// required in production, no userinfo/SSRF hosts)');
    }
  }

  if (env.REDIS_URL && env.REDIS_URL.trim().length > 0) {
    const trimmedRedis = env.REDIS_URL.trim();
    if (!trimmedRedis.startsWith('redis://') && !trimmedRedis.startsWith('rediss://')) {
      errors.push('REDIS_URL must start with redis:// or rediss://');
    }
  }

  if ((env.ARTIFACT_STORAGE_BACKEND || '').trim().toLowerCase() === 's3') {
    const reqS3 = [
      'ARTIFACT_S3_ENDPOINT',
      'ARTIFACT_S3_BUCKET',
      'ARTIFACT_S3_ACCESS_KEY_ID',
      'ARTIFACT_S3_SECRET_ACCESS_KEY',
    ];
    for (const k of reqS3) {
      if (!env[k] || env[k]!.trim().length === 0) {
        errors.push(`ARTIFACT_STORAGE_BACKEND=s3 requires ${k}`);
      }
    }
    if (isProd && env.ARTIFACT_S3_ENDPOINT && !env.ARTIFACT_S3_ENDPOINT.trim().startsWith('https://')) {
      errors.push('ARTIFACT_S3_ENDPOINT must use https:// in production');
    }
  }

  if (isProd && !env.REDIS_URL?.trim() && !env.REDIS_HOST?.trim()) {
    warnings.push('REDIS_URL is unset in production; API will operate in single-replica degraded memory mode');
  }
  if (isProd && !env.ALERT_WEBHOOK_URL?.trim()) {
    warnings.push('ALERT_WEBHOOK_URL is unset in production; alerts will be logged only (no push notification)');
  }

  const hasDatabaseUrl = Boolean(env.DATABASE_URL && env.DATABASE_URL.trim().length > 0);
  const hasDiscretePg = Boolean(
    env.POSTGRES_HOST?.trim() && env.POSTGRES_DB?.trim() && env.POSTGRES_USER?.trim(),
  );
  if (!hasDatabaseUrl && !hasDiscretePg) {
    if (isProd) {
      errors.push('Missing database configuration: set DATABASE_URL or POSTGRES_HOST/POSTGRES_DB/POSTGRES_USER');
    } else {
      warnings.push('No DATABASE_URL or discrete POSTGRES_* config detected; falling back to local defaults');
    }
  }

  if (isProd && env.DB_SYNCHRONIZE === 'true') {
    errors.push('DB_SYNCHRONIZE=true is forbidden in production; use versioned SQL migrations');
  }

  const corsOrigins = (env.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (isProd && (corsOrigins.length === 0 || corsOrigins.includes('*'))) {
    errors.push('CORS_ORIGIN must be an explicit origin allowlist in production (wildcard * is forbidden)');
  }

  if (errors.length > 0) {
    throw new Error(
      `[Cambium Startup Validation] Invalid ${environment} configuration:\n- ${errors.join('\n- ')}`,
    );
  }

  return {
    valid: true,
    environment,
    errors,
    warnings,
  };
}
