import { Queue } from 'bullmq';
import { redisConnection } from './connection';

/**
 * Queue Definitions
 * Centralized queue instances for the application
 */

// Vision processing queue - for analyzing images with Claude Vision API
export const visionQueue = new Queue('vision', {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: 100, // Keep last 100 completed jobs
    removeOnFail: 500, // Keep last 500 failed jobs
  },
});

// Item processing queue - for batch operations on items
export const itemQueue = new Queue('item', {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: 100,
    removeOnFail: 500,
  },
});

// Photo upload queue - for background photo uploads to cloud storage
export const photoQueue = new Queue('photo', {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 5, // More retries for network operations
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: 100,
    removeOnFail: 500,
  },
});

/**
 * Job Type Definitions
 */

export interface VisionJobData {
  imageUrl: string;
  imageData?: string;
  userId: string;
  itemId?: string;
  prompt?: string;
  mediaType?: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
}

export interface ItemJobData {
  type: 'bulk_update' | 'bulk_delete' | 'move_items';
  userId: string;
  itemIds: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data?: Record<string, any>;
}

export interface PhotoJobData {
  photoId: string;
  userId: string;
  itemId?: string;
  imageData: string; // Base64 encoded image data
  mimeType: string;
  originalFileName?: string;
}

export interface PhotoJobResult {
  photoId: string;
  originalUrl: string;
  thumbnailUrl: string;
  size: number;
  mimeType: string;
  width?: number;
  height?: number;
}
