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

// Export queue - for generating exports/reports
export const exportQueue = new Queue('export', {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 2,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
    removeOnComplete: 50,
    removeOnFail: 200,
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
  data?: Record<string, any>;
}

export interface ExportJobData {
  userId: string;
  format: 'csv' | 'pdf' | 'json';
  filters?: Record<string, any>;
  email?: string;
}
