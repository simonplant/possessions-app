import Redis from 'ioredis';

function isValidRedisUrl(url: string | undefined): url is string {
  if (!url) return false;
  if (url === 'CHANGE_ME' || url.startsWith('${')) return false;
  return url.startsWith('redis://') || url.startsWith('rediss://');
}

const redisUrl = process.env.REDIS_URL;

// During build time, Redis won't be used - export null connections
// that will be checked at runtime
const isBuildTime = !isValidRedisUrl(redisUrl);

// Create Redis connection for BullMQ
// BullMQ requires a connection that can be shared across queues and workers
export const redisConnection = isBuildTime
  ? (null as unknown as Redis)
  : new Redis(redisUrl, {
      maxRetriesPerRequest: null, // Required for BullMQ
    });

// Optional: Export a separate connection for general Redis operations (caching, etc.)
export const redisClient = isBuildTime
  ? (null as unknown as Redis)
  : new Redis(redisUrl);

// Graceful shutdown
if (!isBuildTime) {
  process.on('SIGTERM', async () => {
    await redisConnection.quit();
    await redisClient.quit();
  });
}
