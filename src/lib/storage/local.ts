/**
 * Local filesystem storage. Files live under `basePath` (absolute, or relative to the working
 * directory), outside `public/`, and are served only through authenticated routes.
 */

import { writeFile, readFile, unlink, access, mkdir } from 'fs/promises';
import { dirname, resolve, sep } from 'path';
import type { StorageProvider, UploadOptions, UploadResult } from './provider';

export interface LocalStorageConfig {
  basePath: string;
  /** Prefix for getUrl; files are served only by authenticated routes, never statically. */
  baseUrl?: string;
}

export class LocalStorageProvider implements StorageProvider {
  private root: string;
  private baseUrl: string;

  constructor(config: LocalStorageConfig) {
    this.root = resolve(config.basePath);
    this.baseUrl = config.baseUrl || '/uploads';
  }

  /** Absolute path for a key; refuses keys that escape the root. */
  private pathFor(key: string): string {
    const full = resolve(this.root, key.replace(/^\/+/, ''));
    if (!full.startsWith(this.root + sep)) throw new Error('storage key escapes the storage root');
    return full;
  }

  async upload(path: string, data: Buffer, _options: UploadOptions): Promise<UploadResult> {
    const fullPath = this.pathFor(path);
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, data);
    return { url: this.getUrl(path), path, size: data.length };
  }

  async read(path: string): Promise<Buffer> {
    return readFile(this.pathFor(path));
  }

  async delete(path: string): Promise<void> {
    try {
      await unlink(this.pathFor(path));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }

  async exists(path: string): Promise<boolean> {
    try {
      await access(this.pathFor(path));
      return true;
    } catch {
      return false;
    }
  }

  getUrl(path: string): string {
    return `${this.baseUrl}/${path.replace(/^\/+/, '')}`;
  }
}
