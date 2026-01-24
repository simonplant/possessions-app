import { Worker, Job } from 'bullmq';
import { redisConnection } from './connection';
import { VisionJobData, ItemJobData, PhotoJobData, PhotoJobResult } from './queues';
import { ServiceFactory } from '../service-factory';
import { getPhotoService } from '@/services/photo';
import { logWarning, logError } from '@/lib/error-logger';
import { getStorageProvider } from '@/lib/storage';

/**
 * Vision Worker
 * Processes image analysis jobs using Claude Vision API
 */
export const visionWorker = new Worker<VisionJobData>(
  'vision',
  async (job: Job<VisionJobData>) => {
    const { imageUrl, imageData, itemId, prompt, mediaType } = job.data;

    const factory = ServiceFactory.getInstance();
    const visionService = factory.getVisionService();

    // Process the image
    const result = await visionService.analyzeImage(imageData || imageUrl, prompt, mediaType);

    // If itemId is provided, update the item with extracted data
    if (itemId) {
      const inventoryService = factory.getInventoryService();
      // Extract structured data from the AI response
      const extractedData = visionService.extractStructuredData(result);
      await inventoryService.updateItem(itemId, {
        aiExtractedData: (extractedData.length > 0 ? extractedData[0] : {}) as Record<
          string,
          unknown
        >,
      });
    }

    return result;
  },
  {
    connection: redisConnection,
    concurrency: 5, // Process 5 images concurrently
  }
);

/**
 * Item Worker
 * Processes batch operations on items
 */
export const itemWorker = new Worker<ItemJobData>(
  'item',
  async (job: Job<ItemJobData>) => {
    const { type, itemIds, data } = job.data;

    const factory = ServiceFactory.getInstance();
    const inventoryService = factory.getInventoryService();

    switch (type) {
      case 'bulk_update':
        for (const itemId of itemIds) {
          await inventoryService.updateItem(itemId, data || {});
          await job.updateProgress(((itemIds.indexOf(itemId) + 1) / itemIds.length) * 100);
        }
        break;

      case 'bulk_delete':
        for (const itemId of itemIds) {
          await inventoryService.deleteItem(itemId);
          await job.updateProgress(((itemIds.indexOf(itemId) + 1) / itemIds.length) * 100);
        }
        break;

      case 'move_items':
        // Custom logic for moving items
        for (const itemId of itemIds) {
          await inventoryService.updateItem(itemId, {
            currentLocationId: data?.currentLocationId,
            currentContainerId: data?.currentContainerId,
            state: data?.state,
          });
          await job.updateProgress(((itemIds.indexOf(itemId) + 1) / itemIds.length) * 100);
        }
        break;
    }

    return { processed: itemIds.length };
  },
  {
    connection: redisConnection,
    concurrency: 3,
  }
);

/**
 * Photo Worker
 * Processes photo uploads and thumbnail generation
 */
export const photoWorker = new Worker<PhotoJobData, PhotoJobResult>(
  'photo',
  async (job: Job<PhotoJobData>) => {
    const { photoId, itemId, imageData, mimeType } = job.data;
    // userId is available in job.data for logging/auditing if needed

    const photoService = getPhotoService();
    const extension = photoService.getExtensionFromMimeType(mimeType);

    // Decode base64 image data
    const base64Data = imageData.includes(',') ? imageData.split(',')[1] : imageData;
    const buffer = Buffer.from(base64Data, 'base64');

    await job.updateProgress(10);

    // Get storage provider
    const storage = await getStorageProvider();

    // Upload original image
    const originalFilename = `${photoId}.${extension}`;
    const uploadResult = await storage.upload(originalFilename, buffer, {
      contentType: mimeType,
      public: true,
    });

    await job.updateProgress(40);

    // Generate thumbnail using sharp (imported dynamically to avoid issues in environments without sharp)
    let originalWidth: number | undefined;
    let originalHeight: number | undefined;
    let thumbnailUrl = storage.getUrl(`${photoId}_thumb.${extension}`);

    try {
      // Dynamic import of sharp
      const sharp = (await import('sharp')).default;

      // Get original dimensions
      const metadata = await sharp(buffer).metadata();
      originalWidth = metadata.width;
      originalHeight = metadata.height;

      // Generate thumbnail
      const config = photoService.getConfig();
      const thumbnailBuffer = await sharp(buffer)
        .resize(config.thumbnailWidth, config.thumbnailHeight, {
          fit: 'cover',
          position: 'centre',
        })
        .jpeg({ quality: 80 })
        .toBuffer();

      // Upload thumbnail (always as jpg for consistency)
      await storage.upload(`${photoId}_thumb.jpg`, thumbnailBuffer, {
        contentType: 'image/jpeg',
        public: true,
      });
      thumbnailUrl = storage.getUrl(`${photoId}_thumb.jpg`);
    } catch (sharpError) {
      // If sharp fails, upload original as thumbnail (fallback)
      logWarning('Sharp thumbnail generation failed, using original', { componentName: 'PhotoWorker', metadata: { photoId, error: String(sharpError) } });
      await storage.upload(`${photoId}_thumb.${extension}`, buffer, {
        contentType: mimeType,
        public: true,
      });
    }

    await job.updateProgress(80);

    // If itemId is provided, update the item with the photo URL
    if (itemId) {
      try {
        const factory = ServiceFactory.getInstance();
        const inventoryService = factory.getInventoryService();

        // Get current item to append to images array
        const item = await inventoryService.getItem(itemId);
        if (item) {
          const currentImages = (item.images as string[]) || [];
          await inventoryService.updateItem(itemId, {
            images: [...currentImages, uploadResult.url],
          });
        }
      } catch (updateError) {
        // Log but don't fail the upload - the photo is saved
        logWarning('Failed to update item with photo URL', { componentName: 'PhotoWorker', metadata: { itemId, error: String(updateError) } });
      }
    }

    await job.updateProgress(100);

    const result: PhotoJobResult = {
      photoId,
      originalUrl: uploadResult.url,
      thumbnailUrl,
      size: buffer.length,
      mimeType,
      width: originalWidth,
      height: originalHeight,
    };

    return result;
  },
  {
    connection: redisConnection,
    concurrency: 3, // Process 3 photos concurrently
  }
);

// Error handling for workers
[visionWorker, itemWorker, photoWorker].forEach((worker) => {
  worker.on('failed', (job, err) => {
    logError(err, { componentName: 'QueueWorker', metadata: { jobId: job?.id, queueName: job?.queueName } });
  });
});
