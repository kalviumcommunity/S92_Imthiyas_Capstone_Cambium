import * as fs from 'node:fs';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import {
  ArtifactStorageProvider,
  PutObjectResult,
  StorageDescriptor,
  assertSafeStorageKey,
} from './artifact-storage.provider';

/**
 * Local filesystem storage with atomic temp-file + rename writes and strict
 * directory containment checks. Reports `durable: true` ONLY when the operator
 * explicitly confirms a persistent volume via `UPLOAD_STORAGE_PERSISTENT=true`.
 */
export class LocalDiskStorageProvider implements ArtifactStorageProvider {
  private readonly baseDir: string;

  constructor(baseDir: string = path.resolve(process.cwd(), 'uploads', 'artifacts')) {
    this.baseDir = path.resolve(baseDir);
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  getBaseDir(): string {
    return this.baseDir;
  }

  resolvePath(storageKey: string): string {
    const safeKey = assertSafeStorageKey(storageKey);
    const resolved = path.resolve(this.baseDir, safeKey);
    if (!resolved.startsWith(this.baseDir + path.sep)) {
      throw new Error(`Resolved storage path escapes base directory: ${safeKey}`);
    }
    if (fs.existsSync(resolved)) {
      const stat = fs.lstatSync(resolved);
      if (stat.isSymbolicLink()) {
        throw new Error(`Symlink storage path rejected: ${safeKey}`);
      }
      const realBase = fs.realpathSync(this.baseDir);
      const realTarget = fs.realpathSync(resolved);
      if (!realTarget.startsWith(realBase + path.sep)) {
        throw new Error(`Resolved storage realpath escapes base directory: ${safeKey}`);
      }
    }
    return resolved;
  }

  async putObject(
    storageKey: string,
    buffer: Buffer,
    _contentType: string,
  ): Promise<PutObjectResult> {
    const safeKey = assertSafeStorageKey(storageKey);
    const finalPath = this.resolvePath(safeKey);
    const tmpPath = `${finalPath}.tmp.${randomUUID()}`;
    try {
      await fs.promises.writeFile(tmpPath, buffer);
      await fs.promises.rename(tmpPath, finalPath);
    } catch (err) {
      await fs.promises.unlink(tmpPath).catch(() => {});
      throw err;
    }
    return {
      storageKey: safeKey,
      backend: 'local',
      locationRef: finalPath,
    };
  }

  async getObjectStream(storageKey: string): Promise<Readable> {
    const filePath = this.resolvePath(storageKey);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Object not found: ${storageKey}`);
    }
    return fs.createReadStream(filePath);
  }

  async getObjectBuffer(storageKey: string): Promise<Buffer> {
    const filePath = this.resolvePath(storageKey);
    return fs.promises.readFile(filePath);
  }

  async exists(storageKey: string): Promise<boolean> {
    const filePath = this.resolvePath(storageKey);
    return fs.existsSync(filePath);
  }

  async deleteObject(storageKey: string): Promise<void> {
    const filePath = this.resolvePath(storageKey);
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath);
    }
  }

  async listKeys(prefix?: string): Promise<string[]> {
    if (!fs.existsSync(this.baseDir)) return [];
    const entries = await fs.promises.readdir(this.baseDir, { withFileTypes: true });
    return entries
      .filter((e) => e.isFile() && !e.name.includes('.tmp.'))
      .map((e) => e.name)
      .filter((name) => (!prefix ? true : name.startsWith(prefix)));
  }

  describe(): StorageDescriptor {
    return {
      backend: 'local',
      durable: process.env.UPLOAD_STORAGE_PERSISTENT === 'true',
      configured: true,
    };
  }
}
