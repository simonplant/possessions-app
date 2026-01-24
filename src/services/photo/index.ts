/**
 * Photo Service
 *
 * Handles photo uploads, thumbnail generation, and cloud storage integration.
 * Supports both local development (filesystem) and production (cloud storage).
 *
 * Features:
 * - Background upload via BullMQ queue
 * - Thumbnail generation using sharp
 * - Exponential backoff retry on failures
 * - CDN URL generation for fast delivery
 */

import { randomUUID } from 'crypto';

// Photo upload job data for the queue
export interface PhotoUploadJobData {
  photoId: string;
  userId: string;
  itemId?: string;
  imageData: string; // Base64 encoded image data
  mimeType: string;
  originalFileName?: string;
}

// Result of a photo upload
export interface PhotoUploadResult {
  photoId: string;
  originalUrl: string;
  thumbnailUrl: string;
  size: number;
  mimeType: string;
  width?: number;
  height?: number;
}

// Pending upload stored for retry
export interface PendingPhotoUpload {
  photoId: string;
  userId: string;
  itemId?: string;
  imageData: string;
  mimeType: string;
  createdAt: Date;
  retryCount: number;
  lastError?: string;
  status: 'pending' | 'uploading' | 'completed' | 'failed';
}

// Storage configuration
export interface PhotoStorageConfig {
  provider: 'local' | 'gcs' | 'supabase' | 's3';
  basePath?: string;
  bucketName?: string;
  cdnBaseUrl?: string;
  maxSizeBytes: number;
  allowedMimeTypes: string[];
  thumbnailWidth: number;
  thumbnailHeight: number;
}

// Default configuration
const DEFAULT_CONFIG: PhotoStorageConfig = {
  provider: 'local',
  basePath: 'public/uploads',
  maxSizeBytes: 10 * 1024 * 1024, // 10MB
  allowedMimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic'],
  thumbnailWidth: 300,
  thumbnailHeight: 300,
  cdnBaseUrl: '',
};

// Validation errors
export class PhotoValidationError extends Error {
  constructor(
    message: string,
    public code: string,
    public allowedTypes?: string[],
    public maxSize?: number
  ) {
    super(message);
    this.name = 'PhotoValidationError';
  }
}

/**
 * Photo Service Class
 */
export class PhotoService {
  private config: PhotoStorageConfig;

  constructor(config: Partial<PhotoStorageConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Validate an image before upload
   */
  validateImage(mimeType: string, sizeBytes: number): void {
    // Check file type
    if (!this.config.allowedMimeTypes.includes(mimeType)) {
      throw new PhotoValidationError(
        `Invalid file type "${mimeType}". Allowed types: ${this.config.allowedMimeTypes.join(', ')}`,
        'INVALID_FILE_TYPE',
        this.config.allowedMimeTypes
      );
    }

    // Check file size
    if (sizeBytes > this.config.maxSizeBytes) {
      const maxSizeMB = Math.round(this.config.maxSizeBytes / 1024 / 1024);
      throw new PhotoValidationError(
        `File too large. Maximum size is ${maxSizeMB}MB`,
        'FILE_TOO_LARGE',
        undefined,
        this.config.maxSizeBytes
      );
    }
  }

  /**
   * Generate a unique photo ID
   */
  generatePhotoId(): string {
    const timestamp = Date.now();
    const uuid = randomUUID().slice(0, 8);
    return `photo_${timestamp}_${uuid}`;
  }

  /**
   * Generate URLs for a photo
   */
  generateUrls(photoId: string, extension: string): { originalUrl: string; thumbnailUrl: string } {
    const cdnBase = this.config.cdnBaseUrl || '';
    const basePath = this.config.provider === 'local' ? '/uploads' : `/${this.config.bucketName}`;

    return {
      originalUrl: `${cdnBase}${basePath}/${photoId}.${extension}`,
      thumbnailUrl: `${cdnBase}${basePath}/${photoId}_thumb.${extension}`,
    };
  }

  /**
   * Get extension from MIME type
   */
  getExtensionFromMimeType(mimeType: string): string {
    const mimeToExt: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/heic': 'heic',
      'image/gif': 'gif',
    };
    return mimeToExt[mimeType] || 'jpg';
  }

  /**
   * Create a pending upload record
   */
  createPendingUpload(
    userId: string,
    imageData: string,
    mimeType: string,
    itemId?: string
  ): PendingPhotoUpload {
    return {
      photoId: this.generatePhotoId(),
      userId,
      itemId,
      imageData,
      mimeType,
      createdAt: new Date(),
      retryCount: 0,
      status: 'pending',
    };
  }

  /**
   * Calculate backoff delay for retry (exponential backoff)
   */
  calculateRetryDelay(retryCount: number): number {
    // Base delay of 1 second, exponential backoff with max of 5 minutes
    const baseDelay = 1000;
    const maxDelay = 5 * 60 * 1000;
    const delay = Math.min(baseDelay * Math.pow(2, retryCount), maxDelay);
    // Add jitter (±20%)
    const jitter = delay * 0.2 * (Math.random() * 2 - 1);
    return Math.round(delay + jitter);
  }

  /**
   * Check if upload should be retried
   */
  shouldRetry(retryCount: number, maxRetries: number = 5): boolean {
    return retryCount < maxRetries;
  }

  /**
   * Get storage configuration
   */
  getConfig(): PhotoStorageConfig {
    return { ...this.config };
  }

  /**
   * Calculate file size from base64 data
   */
  calculateBase64Size(base64Data: string): number {
    // Remove data URL prefix if present
    const base64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    // Calculate original size from base64 length
    // Base64 encodes 3 bytes as 4 characters, plus potential padding
    const padding = (base64.match(/=/g) || []).length;
    return Math.floor((base64.length * 3) / 4) - padding;
  }

  /**
   * Parse data URL to get mime type and base64 data
   */
  parseDataUrl(dataUrl: string): { mimeType: string; base64Data: string } | null {
    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      return null;
    }
    return {
      mimeType: match[1],
      base64Data: match[2],
    };
  }
}

// Singleton instance
let photoServiceInstance: PhotoService | null = null;

/**
 * Get the photo service instance
 */
export function getPhotoService(config?: Partial<PhotoStorageConfig>): PhotoService {
  if (!photoServiceInstance || config) {
    photoServiceInstance = new PhotoService(config);
  }
  return photoServiceInstance;
}

/**
 * Reset the singleton (for testing)
 */
export function resetPhotoService(): void {
  photoServiceInstance = null;
}
