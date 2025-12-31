import Redis from 'ioredis';

if (!process.env.REDIS_URL) {
  throw new Error('REDIS_URL environment variable is not set');
}

// Create Redis connection for BullMQ
// BullMQ requires a connection that can be shared across queues and workers
export const redisConnection = new Redis(process.env.REDIS_URL, {
  maxRetriesPerRequest: null, // Required for BullMQ
});

// Optional: Export a separate connection for general Redis operations (caching, etc.)
export const redisClient = new Redis(process.env.REDIS_URL);

// Graceful shutdown
process.on('SIGTERM', async () => {
  await redisConnection.quit();
  await redisClient.quit();
});
