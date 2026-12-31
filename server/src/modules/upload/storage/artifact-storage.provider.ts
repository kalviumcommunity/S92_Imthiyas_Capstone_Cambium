import type { Readable } from 'node:stream';

export type StorageBackendType = 'local' | 's3_compatible';

export interface StorageDescriptor {
  backend: StorageBackendType;
  durable: boolean;
  configured: boolean;
}

export interface PutObjectResult {
  storageKey: string;
  backend: StorageBackendType;
  locationRef: string;
}

/**
 * Minimal storage provider abstraction preserving Cambium's modular monolith.
 * Supports local atomic disk storage (dev/single-host with mounted volume) and
 * zero-SDK S3-compatible object storage (Cloudflare R2, Supabase Storage S3, MinIO).
 */
export interface ArtifactStorageProvider {
  putObject(storageKey: string, buffer: Buffer, contentType: string): Promise<PutObjectResult>;
  getObjectStream(storageKey: string): Promise<Readable>;
  getObjectBuffer(storageKey: string): Promise<Buffer>;
  exists(storageKey: string): Promise<boolean>;
  deleteObject(storageKey: string): Promise<void>;
  listKeys(prefix?: string): Promise<string[]>;
  describe(): StorageDescriptor;
}

export function assertSafeStorageKey(storageKey: string): string {
  if (!storageKey || typeof storageKey !== 'string') {
    throw new Error('Storage key must be a non-empty string.');
  }
  if (storageKey.includes('\0') || storageKey.includes('\\')) {
    throw new Error('Invalid character in storage key.');
  }
  const normalized = storageKey.trim();
  if (normalized.startsWith('/') || normalized.includes('..')) {
    throw new Error('Path traversal rejected in storage key.');
  }
  return normalized;
}
