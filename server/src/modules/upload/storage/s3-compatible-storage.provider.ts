import * as crypto from 'node:crypto';
import * as net from 'node:net';
import { Readable } from 'node:stream';
import {
  ArtifactStorageProvider,
  PutObjectResult,
  StorageDescriptor,
  assertSafeStorageKey,
} from './artifact-storage.provider';
import {
  isBlockedInternalHostname,
  isPrivateOrReservedIp,
  normalizeHostnameForSsrf,
} from '../../../common/security/ssrf-validator';

export interface S3CompatibleConfig {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

const REQUEST_TIMEOUT_MS = 30_000;

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmac(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function rfc3986Encode(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) =>
    `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeS3Path(key: string): string {
  return key
    .split('/')
    .map((seg) => rfc3986Encode(seg))
    .join('/');
}

function isBlockedEndpointHost(hostname: string): boolean {
  const h = normalizeHostnameForSsrf(hostname);
  if (h === 'metadata.google.internal' || h === 'metadata.goog' || h === '169.254.169.254') {
    return true;
  }
  if (/^169\.254\./.test(h)) return true;
  const isProd = process.env.NODE_ENV === 'production';
  const allowPrivate = process.env.ARTIFACT_S3_ALLOW_PRIVATE_ENDPOINT === 'true';
  if (isProd && !allowPrivate) {
    if (isBlockedInternalHostname(h)) return true;
    if (net.isIP(h) && isPrivateOrReservedIp(h)) return true;
  }
  return false;
}

function unescapeXml(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

/**
 * Zero-dependency S3-compatible object storage adapter using AWS Signature V4
 * and native Node fetch(). Supports path-prefixed endpoints (e.g. Supabase Storage
 * `/storage/v1/s3`), Cloudflare R2, Backblaze B2, and MinIO.
 */
export class S3CompatibleStorageProvider implements ArtifactStorageProvider {
  private readonly cfg: S3CompatibleConfig;
  private readonly origin: string;
  private readonly basePath: string;
  private readonly hostHeader: string;

  constructor(cfg?: Partial<S3CompatibleConfig>) {
    const endpoint = (cfg?.endpoint ?? process.env.ARTIFACT_S3_ENDPOINT ?? '').trim().replace(/\/+$/, '');
    const bucket = (cfg?.bucket ?? process.env.ARTIFACT_S3_BUCKET ?? '').trim();
    const region = (cfg?.region ?? process.env.ARTIFACT_S3_REGION ?? 'auto').trim();
    const accessKeyId = (cfg?.accessKeyId ?? process.env.ARTIFACT_S3_ACCESS_KEY_ID ?? '').trim();
    const secretAccessKey = (cfg?.secretAccessKey ?? process.env.ARTIFACT_S3_SECRET_ACCESS_KEY ?? '').trim();

    if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
      throw new Error(
        'S3-compatible artifact storage requires ARTIFACT_S3_ENDPOINT, ARTIFACT_S3_BUCKET, ARTIFACT_S3_ACCESS_KEY_ID, and ARTIFACT_S3_SECRET_ACCESS_KEY.',
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(endpoint);
    } catch {
      throw new Error('ARTIFACT_S3_ENDPOINT is not a valid URL.');
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('ARTIFACT_S3_ENDPOINT must use https:// (or http:// in local dev).');
    }
    if (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') {
      throw new Error('ARTIFACT_S3_ENDPOINT must use https:// in production.');
    }
    if (parsed.username || parsed.password) {
      throw new Error('ARTIFACT_S3_ENDPOINT must not contain embedded credentials.');
    }
    if (isBlockedEndpointHost(parsed.hostname)) {
      throw new Error('ARTIFACT_S3_ENDPOINT host is blocked by SSRF policy.');
    }

    this.cfg = { endpoint, bucket, region, accessKeyId, secretAccessKey };
    this.origin = parsed.origin;
    this.basePath = parsed.pathname.replace(/\/+$/, '');
    this.hostHeader = parsed.host;
  }

  private signRequest(
    method: string,
    canonicalUri: string,
    canonicalQuery: string,
    payloadHash: string,
    extraHeaders: Record<string, string> = {},
  ): { url: string; headers: Record<string, string> } {
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);

    const headers: Record<string, string> = {
      host: this.hostHeader,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      ...extraHeaders,
    };

    const sortedKeys = Object.keys(headers)
      .map((k) => k.toLowerCase())
      .sort();
    const headerMap = Object.fromEntries(
      Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v.trim()]),
    );
    const canonicalHeaders = sortedKeys.map((k) => `${k}:${headerMap[k]}\n`).join('');
    const signedHeaders = sortedKeys.join(';');

    const canonicalRequest = [
      method.toUpperCase(),
      canonicalUri,
      canonicalQuery,
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const scope = `${dateStamp}/${this.cfg.region}/s3/aws4_request`;
    const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');

    const kDate = hmac(`AWS4${this.cfg.secretAccessKey}`, dateStamp);
    const kRegion = hmac(kDate, this.cfg.region);
    const kService = hmac(kRegion, 's3');
    const kSigning = hmac(kService, 'aws4_request');
    const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

    const authHeader = `AWS4-HMAC-SHA256 Credential=${this.cfg.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
    const url = `${this.origin}${canonicalUri}${canonicalQuery ? `?${canonicalQuery}` : ''}`;

    const outHeaders: Record<string, string> = {
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authHeader,
      ...extraHeaders,
    };
    return { url, headers: outHeaders };
  }

  private bucketUri(): string {
    return `${this.basePath}/${rfc3986Encode(this.cfg.bucket)}`;
  }

  private objectUri(storageKey: string): { safeKey: string; uri: string } {
    const safeKey = assertSafeStorageKey(storageKey);
    return {
      safeKey,
      uri: `${this.bucketUri()}/${encodeS3Path(safeKey)}`,
    };
  }

  async putObject(
    storageKey: string,
    buffer: Buffer,
    contentType: string,
  ): Promise<PutObjectResult> {
    const { safeKey, uri } = this.objectUri(storageKey);
    const payloadHash = sha256Hex(buffer);
    const { url, headers } = this.signRequest('PUT', uri, '', payloadHash, {
      'content-type': contentType || 'application/octet-stream',
      'content-length': String(buffer.length),
    });
    const res = await fetch(url, {
      method: 'PUT',
      headers,
      body: new Uint8Array(buffer),
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`S3 PUT failed (${res.status}) for artifact object.`);
    }
    return {
      storageKey: safeKey,
      backend: 's3_compatible',
      locationRef: `s3://${this.cfg.bucket}/${safeKey}`,
    };
  }

  async getObjectBuffer(storageKey: string): Promise<Buffer> {
    const { uri } = this.objectUri(storageKey);
    const { url, headers } = this.signRequest('GET', uri, '', sha256Hex(''));
    const res = await fetch(url, {
      method: 'GET',
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`S3 GET failed (${res.status}) for artifact object.`);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  async getObjectStream(storageKey: string): Promise<Readable> {
    const buf = await this.getObjectBuffer(storageKey);
    return Readable.from(buf);
  }

  async exists(storageKey: string): Promise<boolean> {
    const { uri } = this.objectUri(storageKey);
    const { url, headers } = this.signRequest('HEAD', uri, '', sha256Hex(''));
    const res = await fetch(url, {
      method: 'HEAD',
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (res.status === 404) return false;
    if (!res.ok) {
      throw new Error(`S3 HEAD failed (${res.status}) for artifact object.`);
    }
    return true;
  }

  async deleteObject(storageKey: string): Promise<void> {
    const { uri } = this.objectUri(storageKey);
    const { url, headers } = this.signRequest('DELETE', uri, '', sha256Hex(''));
    const res = await fetch(url, {
      method: 'DELETE',
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok && res.status !== 404) {
      throw new Error(`S3 DELETE failed (${res.status}) for artifact object.`);
    }
  }

  async listKeys(prefix?: string): Promise<string[]> {
    const uri = this.bucketUri();
    const keys: string[] = [];
    let continuationToken: string | null = null;
    const maxPages = 100;

    for (let page = 0; page < maxPages; page++) {
      const params: Array<[string, string]> = [['list-type', '2']];
      if (prefix) params.push(['prefix', prefix]);
      if (continuationToken) params.push(['continuation-token', continuationToken]);
      params.sort(([a], [b]) => a.localeCompare(b));
      const canonicalQuery = params
        .map(([k, v]) => `${rfc3986Encode(k)}=${rfc3986Encode(v)}`)
        .join('&');
      const { url, headers } = this.signRequest('GET', uri, canonicalQuery, sha256Hex(''));
      const res = await fetch(url, {
        method: 'GET',
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        throw new Error(`S3 ListObjectsV2 failed (${res.status}).`);
      }
      const xml = await res.text();
      const keyRegex = /<Key>([\s\S]*?)<\/Key>/g;
      let m: RegExpExecArray | null;
      while ((m = keyRegex.exec(xml)) !== null) {
        keys.push(unescapeXml(m[1]));
      }
      const isTruncated = /<IsTruncated>\s*true\s*<\/IsTruncated>/i.test(xml);
      const tokenMatch = xml.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/);
      if (!isTruncated || !tokenMatch?.[1]) break;
      continuationToken = unescapeXml(tokenMatch[1]);
    }
    return keys;
  }

  describe(): StorageDescriptor {
    return {
      backend: 's3_compatible',
      durable: true,
      configured: true,
    };
  }
}
