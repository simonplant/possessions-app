/**
 * Rate Limiting Middleware
 *
 * Redis-backed sliding window rate limiter for API protection.
 * Prevents brute force attacks and API abuse.
 */

import Redis from 'ioredis';

export interface RateLimitConfig {
  /** Maximum requests allowed in the window */
  limit: number;
  /** Window size in seconds */
  windowSeconds: number;
  /** Key prefix for Redis */
  keyPrefix?: string;
}

export interface RateLimitResult {
  /** Whether the request is allowed */
  allowed: boolean;
  /** Requests remaining in current window */
  remaining: number;
  /** Seconds until window resets */
  resetIn: number;
  /** Total limit for this window */
  limit: number;
}

// Default rate limit configurations
export const RATE_LIMITS = {
  // Auth endpoints - strict limits to prevent brute force
  auth: {
    limit: 5,
    windowSeconds: 60,
    keyPrefix: 'rl:auth',
  } as RateLimitConfig,

  // General API endpoints - moderate limits
  api: {
    limit: 100,
    windowSeconds: 60,
    keyPrefix: 'rl:api',
  } as RateLimitConfig,

  // Upload endpoints - lower limits due to resource usage
  upload: {
    limit: 20,
    windowSeconds: 60,
    keyPrefix: 'rl:upload',
  } as RateLimitConfig,

  // AI endpoints - strict due to cost
  ai: {
    limit: 30,
    windowSeconds: 60,
    keyPrefix: 'rl:ai',
  } as RateLimitConfig,
} as const;

// Lazy-loaded Redis client
let redis: Redis | null = null;

function getRedis(): Redis | null {
  if (!process.env.REDIS_URL) {
    return null;
  }

  if (!redis) {
    redis = new Redis(process.env.REDIS_URL, {
      connectTimeout: 5000,
      maxRetriesPerRequest: 1,
    });
  }

  return redis;
}

/**
 * Check rate limit for a given identifier
 *
 * @param identifier - Unique identifier (IP, userId, etc.)
 * @param config - Rate limit configuration
 * @returns Rate limit result with allowed status and metadata
 *
 * @example
 * const result = await checkRateLimit(request.ip, RATE_LIMITS.api);
 * if (!result.allowed) {
 *   return new Response('Too Many Requests', { status: 429 });
 * }
 */
export async function checkRateLimit(
  identifier: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  const client = getRedis();

  // If Redis is not available, allow the request (fail open)
  if (!client) {
    return {
      allowed: true,
      remaining: config.limit,
      resetIn: config.windowSeconds,
      limit: config.limit,
    };
  }

  const key = `${config.keyPrefix ?? 'rl'}:${identifier}`;
  const now = Date.now();
  const windowStart = now - config.windowSeconds * 1000;

  try {
    // Use Redis transaction for atomic operations
    const pipeline = client.pipeline();

    // Remove old entries outside the window
    pipeline.zremrangebyscore(key, 0, windowStart);

    // Add current request
    pipeline.zadd(key, now, `${now}-${Math.random()}`);

    // Count requests in window
    pipeline.zcard(key);

    // Set expiry on the key
    pipeline.expire(key, config.windowSeconds);

    const results = await pipeline.exec();

    // Get count from zcard result
    const count = (results?.[2]?.[1] as number) ?? 0;
    const allowed = count <= config.limit;

    return {
      allowed,
      remaining: Math.max(0, config.limit - count),
      resetIn: config.windowSeconds,
      limit: config.limit,
    };
  } catch (error) {
    // On Redis error, fail open (allow the request)
    console.warn('Rate limit check failed:', error);
    return {
      allowed: true,
      remaining: config.limit,
      resetIn: config.windowSeconds,
      limit: config.limit,
    };
  }
}

/**
 * Get rate limit headers for response
 */
export function getRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    'X-RateLimit-Limit': result.limit.toString(),
    'X-RateLimit-Remaining': result.remaining.toString(),
    'X-RateLimit-Reset': Math.ceil(Date.now() / 1000 + result.resetIn).toString(),
    ...(result.allowed ? {} : { 'Retry-After': result.resetIn.toString() }),
  };
}

/**
 * Extract client identifier from request
 * Uses IP address with fallback to forwarded headers
 */
export function getClientIdentifier(request: Request): string {
  // Check forwarded headers (for proxied requests)
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    // Get first IP in chain (original client)
    return forwarded.split(',')[0].trim();
  }

  // Check real IP header (Cloudflare, nginx)
  const realIp = request.headers.get('x-real-ip');
  if (realIp) {
    return realIp;
  }

  // Fallback to a hash of user-agent + accept headers
  // This is less reliable but provides some differentiation
  const ua = request.headers.get('user-agent') ?? '';
  const accept = request.headers.get('accept') ?? '';
  return `anon-${hashString(ua + accept)}`;
}

function hashString(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(36);
}

/**
 * Cleanup function for graceful shutdown
 */
export async function closeRateLimiter(): Promise<void> {
  if (redis) {
    await redis.quit();
    redis = null;
  }
}
