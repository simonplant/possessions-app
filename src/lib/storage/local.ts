/**
 * Local Filesystem Storage Provider
 *
 * Stores files on the local filesystem, primarily for development.
 * Files are stored in public/uploads by default and served statically.
 */

import { writeFile, unlink, access, mkdir } from 'fs/promises';
import { join, dirname } from 'path';
import type { StorageProvider, UploadOptions, UploadResult } from './provider';

export interface LocalStorageConfig {
  /** Base path for storage (relative to process.cwd()) */
  basePath: string;
  /** Base URL for accessing files */
  baseUrl?: string;
}

export class LocalStorageProvider implements StorageProvider {
  private basePath: string;
  private baseUrl: string;

  constructor(config: LocalStorageConfig) {
    this.basePath = config.basePath;
    // For local storage, files are typically served from /uploads
    this.baseUrl = config.baseUrl || '/uploads';
  }

  async upload(path: string, data: Buffer, _options: UploadOptions): Promise<UploadResult> {
    const fullPath = join(process.cwd(), this.basePath, path);

    // Ensure directory exists
    await mkdir(dirname(fullPath), { recursive: true });

    // Write the file
    await writeFile(fullPath, data);

    return {
      url: this.getUrl(path),
      path,
      size: data.length,
    };
  }

  async delete(path: string): Promise<void> {
    const fullPath = join(process.cwd(), this.basePath, path);
    try {
      await unlink(fullPath);
    } catch (error) {
      // Ignore if file doesn't exist
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }
  }

  async exists(path: string): Promise<boolean> {
    const fullPath = join(process.cwd(), this.basePath, path);
    try {
      await access(fullPath);
      return true;
    } catch {
      return false;
    }
  }

  getUrl(path: string): string {
    // Ensure path doesn't start with a slash to avoid double slashes
    const cleanPath = path.startsWith('/') ? path.slice(1) : path;
    return `${this.baseUrl}/${cleanPath}`;
  }
}
