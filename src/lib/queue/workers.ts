import { Worker, Job } from 'bullmq';
import { redisConnection } from './connection';
import { VisionJobData, ItemJobData } from './queues';
import { ServiceFactory } from '../service-factory';

/**
 * Vision Worker
 * Processes image analysis jobs using Claude Vision API
 */
export const visionWorker = new Worker<VisionJobData>(
  'vision',
  async (job: Job<VisionJobData>) => {
    const { imageUrl, imageData, userId, itemId, prompt, mediaType } = job.data;

    const factory = ServiceFactory.getInstance();
    const visionService = factory.getVisionService();

    // Process the image
    const result = await visionService.analyzeImage(
      imageData || imageUrl,
      prompt,
      mediaType
    );

    // If itemId is provided, update the item with extracted data
    if (itemId) {
      const inventoryService = factory.getInventoryService();
      // Extract structured data from the AI response
      const extractedData = visionService.extractStructuredData(result);
      await inventoryService.updateItem(itemId, {
        aiExtractedData: (extractedData.length > 0 ? extractedData[0] : {}) as Record<string, unknown>,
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
    const { type, userId, itemIds, data } = job.data;

    const factory = ServiceFactory.getInstance();
    const inventoryService = factory.getInventoryService();

    switch (type) {
      case 'bulk_update':
        for (const itemId of itemIds) {
          await inventoryService.updateItem(itemId, data || {});
          await job.updateProgress((itemIds.indexOf(itemId) + 1) / itemIds.length * 100);
        }
        break;

      case 'bulk_delete':
        for (const itemId of itemIds) {
          await inventoryService.deleteItem(itemId);
          await job.updateProgress((itemIds.indexOf(itemId) + 1) / itemIds.length * 100);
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
          await job.updateProgress((itemIds.indexOf(itemId) + 1) / itemIds.length * 100);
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

// Error handling for workers
[visionWorker, itemWorker].forEach((worker) => {
  worker.on('completed', (job) => {
    console.log(`Job ${job.id} in queue ${job.queueName} completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`Job ${job?.id} in queue ${job?.queueName} failed:`, err);
  });
});
