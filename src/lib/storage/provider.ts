/**
 * Storage Provider Abstraction
 *
 * Provides a unified interface for file storage operations across
 * different backends (local filesystem, Google Cloud Storage, etc.)
 */

export interface UploadOptions {
  /** Content type of the file */
  contentType: string;
  /** Whether the file should be publicly accessible */
  public?: boolean;
  /** Custom metadata to attach to the file */
  metadata?: Record<string, string>;
}

export interface UploadResult {
  /** Public or signed URL to access the file */
  url: string;
  /** Storage-specific path/key of the file */
  path: string;
  /** Size in bytes */
  size: number;
}

export interface StorageProvider {
  /**
   * Upload a file to storage
   * @param path - Destination path/key for the file
   * @param data - File data as Buffer
   * @param options - Upload options
   * @returns Upload result with URL and path
   */
  upload(path: string, data: Buffer, options: UploadOptions): Promise<UploadResult>;

  /** Read a file's bytes. */
  read(path: string): Promise<Buffer>;

  /**
   * Delete a file from storage
   * @param path - Path/key of the file to delete
   */
  delete(path: string): Promise<void>;

  /**
   * Check if a file exists
   * @param path - Path/key to check
   */
  exists(path: string): Promise<boolean>;

  /**
   * Get a public URL for a file
   * @param path - Path/key of the file
   * @returns Public URL
   */
  getUrl(path: string): string;
}

export type StorageProviderType = 'local' | 'gcs';

export interface StorageConfig {
  /** Which storage provider to use */
  provider: StorageProviderType;
  /** Base path for local storage (default: data/uploads) */
  localBasePath?: string;
  /** GCS bucket name */
  gcsBucket?: string;
  /** GCS project ID */
  gcsProjectId?: string;
  /** Base URL for accessing files (CDN or bucket URL) */
  baseUrl?: string;
}

/**
 * Get storage configuration from environment
 */
export function getStorageConfig(): StorageConfig {
  const provider = (process.env.STORAGE_PROVIDER || 'local') as StorageProviderType;

  return {
    provider,
    localBasePath: process.env.LOCAL_STORAGE_PATH || 'data/uploads',
    gcsBucket: process.env.GCS_BUCKET_NAME,
    gcsProjectId: process.env.GCP_PROJECT_ID,
    baseUrl: process.env.STORAGE_BASE_URL || '',
  };
}

// Re-export implementations
export { LocalStorageProvider } from './local';
export { GCSStorageProvider } from './gcs';

// Factory function
let storageProviderInstance: StorageProvider | null = null;

/**
 * Get the configured storage provider instance (singleton)
 */
export async function getStorageProvider(): Promise<StorageProvider> {
  if (storageProviderInstance) {
    return storageProviderInstance;
  }

  const config = getStorageConfig();

  if (config.provider === 'gcs') {
    const { GCSStorageProvider } = await import('./gcs');
    storageProviderInstance = new GCSStorageProvider({
      bucket: config.gcsBucket!,
      projectId: config.gcsProjectId,
      baseUrl: config.baseUrl,
    });
  } else {
    const { LocalStorageProvider } = await import('./local');
    storageProviderInstance = new LocalStorageProvider({
      basePath: config.localBasePath!,
      baseUrl: config.baseUrl,
    });
  }

  return storageProviderInstance;
}

/**
 * Reset the singleton (for testing)
 */
export function resetStorageProvider(): void {
  storageProviderInstance = null;
}
