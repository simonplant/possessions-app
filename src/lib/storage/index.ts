/**
 * Storage Module
 *
 * Provides a unified interface for file storage across different backends.
 * Currently supports:
 * - local: Local filesystem (development)
 * - gcs: Google Cloud Storage (production)
 */

export type {
  StorageProvider,
  UploadOptions,
  UploadResult,
  StorageProviderType,
  StorageConfig,
} from './provider';

export { getStorageConfig, getStorageProvider, resetStorageProvider } from './provider';

export { LocalStorageProvider } from './local';
export type { LocalStorageConfig } from './local';

export { GCSStorageProvider } from './gcs';
export type { GCSStorageConfig } from './gcs';
