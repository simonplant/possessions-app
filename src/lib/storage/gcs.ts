/**
 * Google Cloud Storage Provider
 *
 * Stores files in Google Cloud Storage for production deployments.
 * Supports public access and signed URLs.
 */

import type { StorageProvider, UploadOptions, UploadResult } from './provider';

// Lazy-load GCS to avoid loading it in development
let Storage: typeof import('@google-cloud/storage').Storage | null = null;

export interface GCSStorageConfig {
  /** GCS bucket name */
  bucket: string;
  /** GCP project ID (optional if set via GOOGLE_APPLICATION_CREDENTIALS) */
  projectId?: string;
  /** Base URL for accessing files (defaults to GCS public URL) */
  baseUrl?: string;
}

export class GCSStorageProvider implements StorageProvider {
  private bucket: string;
  private projectId?: string;
  private baseUrl: string;
  private storageClient: InstanceType<typeof import('@google-cloud/storage').Storage> | null =
    null;

  constructor(config: GCSStorageConfig) {
    this.bucket = config.bucket;
    this.projectId = config.projectId;
    // Default to GCS public URL format
    this.baseUrl = config.baseUrl || `https://storage.googleapis.com/${config.bucket}`;
  }

  private async getClient(): Promise<InstanceType<typeof import('@google-cloud/storage').Storage>> {
    if (this.storageClient) {
      return this.storageClient;
    }

    // Lazy load the GCS library
    if (!Storage) {
      const gcs = await import('@google-cloud/storage');
      Storage = gcs.Storage;
    }

    this.storageClient = new Storage({
      projectId: this.projectId,
    });

    return this.storageClient;
  }

  async upload(path: string, data: Buffer, options: UploadOptions): Promise<UploadResult> {
    const storage = await this.getClient();
    const bucket = storage.bucket(this.bucket);
    const file = bucket.file(path);

    // Upload the file
    await file.save(data, {
      contentType: options.contentType,
      metadata: {
        contentType: options.contentType,
        ...options.metadata,
      },
      // Make public if requested (default for photos)
      public: options.public ?? true,
    });

    // If public, make the file publicly accessible
    if (options.public ?? true) {
      await file.makePublic();
    }

    return {
      url: this.getUrl(path),
      path,
      size: data.length,
    };
  }

  async read(path: string): Promise<Buffer> {
    const storage = await this.getClient();
    const [data] = await storage.bucket(this.bucket).file(path).download();
    return data;
  }

  async delete(path: string): Promise<void> {
    const storage = await this.getClient();
    const bucket = storage.bucket(this.bucket);
    const file = bucket.file(path);

    try {
      await file.delete();
    } catch (error) {
      // Ignore if file doesn't exist (404)
      const gcsError = error as { code?: number };
      if (gcsError.code !== 404) {
        throw error;
      }
    }
  }

  async exists(path: string): Promise<boolean> {
    const storage = await this.getClient();
    const bucket = storage.bucket(this.bucket);
    const file = bucket.file(path);

    const [exists] = await file.exists();
    return exists;
  }

  getUrl(path: string): string {
    // Ensure path doesn't start with a slash
    const cleanPath = path.startsWith('/') ? path.slice(1) : path;
    return `${this.baseUrl}/${cleanPath}`;
  }

  /**
   * Generate a signed URL for temporary access
   * @param path - File path
   * @param expiresInMinutes - URL expiration time in minutes (default: 60)
   */
  async getSignedUrl(path: string, expiresInMinutes: number = 60): Promise<string> {
    const storage = await this.getClient();
    const bucket = storage.bucket(this.bucket);
    const file = bucket.file(path);

    const [signedUrl] = await file.getSignedUrl({
      action: 'read',
      expires: Date.now() + expiresInMinutes * 60 * 1000,
    });

    return signedUrl;
  }
}
