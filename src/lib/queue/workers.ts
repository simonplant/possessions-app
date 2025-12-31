import { Worker, Job } from 'bullmq';
import { redisConnection } from './connection';
import { VisionJobData, ItemJobData, ExportJobData } from './queues';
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
      await inventoryService.updateItem(itemId, {
        aiExtractedData: result,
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
            roomId: data?.roomId,
            boxId: data?.boxId,
            status: data?.status,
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

/**
 * Export Worker
 * Processes export/report generation jobs
 */
export const exportWorker = new Worker<ExportJobData>(
  'export',
  async (job: Job<ExportJobData>) => {
    const { userId, format, filters, email } = job.data;

    const factory = ServiceFactory.getInstance();
    const searchService = factory.getSearchService();

    // Get items based on filters
    const items = await searchService.searchItems(userId, '', filters);

    // Generate export based on format
    let result;
    switch (format) {
      case 'csv':
        // TODO: Implement CSV generation
        result = { format: 'csv', itemCount: items.length };
        break;
      case 'pdf':
        // TODO: Implement PDF generation
        result = { format: 'pdf', itemCount: items.length };
        break;
      case 'json':
        result = { format: 'json', data: items };
        break;
    }

    // TODO: If email provided, send the export via email

    return result;
  },
  {
    connection: redisConnection,
    concurrency: 2,
  }
);

// Error handling for workers
[visionWorker, itemWorker, exportWorker].forEach((worker) => {
  worker.on('completed', (job) => {
    console.log(`Job ${job.id} in queue ${job.queueName} completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`Job ${job?.id} in queue ${job?.queueName} failed:`, err);
  });
});
