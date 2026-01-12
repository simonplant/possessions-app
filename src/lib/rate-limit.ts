/**
 * Rate Limiting Middleware
 *
 * Redis-backed sliding window rate limiter for API protection.
 * Prevents brute force attacks and API abuse.
 *
 * Configuration via environment variables:
 * - RATE_LIMIT_AUTH_LIMIT: Max auth requests per window (default: 5)
 * - RATE_LIMIT_AUTH_WINDOW: Auth window in seconds (default: 60)
 * - RATE_LIMIT_API_LIMIT: Max API requests per window (default: 100)
 * - RATE_LIMIT_API_WINDOW: API window in seconds (default: 60)
 * - RATE_LIMIT_UPLOAD_LIMIT: Max upload requests per window (default: 20)
 * - RATE_LIMIT_UPLOAD_WINDOW: Upload window in seconds (default: 60)
 * - RATE_LIMIT_AI_LIMIT: Max AI requests per window (default: 30)
 * - RATE_LIMIT_AI_WINDOW: AI window in seconds (default: 60)
 * - RATE_LIMIT_ENABLED: Set to "false" to disable rate limiting (default: true)
 * - RATE_LIMIT_FAIL_MODE: "closed" or "open" (default: "closed" in production, "open" in development)
 *   - closed: Deny requests when Redis is unavailable (secure, protects against brute force)
 *   - open: Allow requests when Redis is unavailable (less secure, maintains availability)
 */

import Redis from 'ioredis';
import { logWarning } from '@/lib/error-logger';

export type RateLimitFailMode = 'open' | 'closed';

export interface RateLimitConfig {
  /** Maximum requests allowed in the window */
  limit: number;
  /** Window size in seconds */
  windowSeconds: number;
  /** Key prefix for Redis */
  keyPrefix?: string;
}

export type RateLimitDenyReason = 'rate_limit_exceeded' | 'redis_unavailable' | null;

export interface RateLimitResult {
  /** Whether the request is allowed */
  allowed: boolean;
  /** Requests remaining in current window */
  remaining: number;
  /** Seconds until window resets */
  resetIn: number;
  /** Total limit for this window */
  limit: number;
  /** Reason for denial (null if allowed) */
  reason: RateLimitDenyReason;
}

/**
 * Parse an environment variable as an integer with a default value
 */
export function parseEnvInt(name: string, defaultValue: number): number {
  const value = process.env[name];
  if (!value) return defaultValue;
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}

/**
 * Check if rate limiting is enabled
 */
export function isRateLimitEnabled(): boolean {
  const value = process.env.RATE_LIMIT_ENABLED;
  // Enabled by default, only disabled if explicitly set to "false"
  return value?.toLowerCase() !== 'false';
}

/**
 * Get the fail mode for rate limiting when Redis is unavailable
 * - "closed": Deny requests (secure, default in production)
 * - "open": Allow requests (maintains availability, default in development)
 */
export function getFailMode(): RateLimitFailMode {
  const envValue = process.env.RATE_LIMIT_FAIL_MODE?.toLowerCase();

  // If explicitly set, use that value
  if (envValue === 'open') return 'open';
  if (envValue === 'closed') return 'closed';

  // Default based on environment: closed in production, open in development
  const isProduction = process.env.NODE_ENV === 'production';
  return isProduction ? 'closed' : 'open';
}

/**
 * Get rate limit configuration with env var overrides
 */
function getRateLimitConfig(
  envPrefix: string,
  defaults: { limit: number; windowSeconds: number; keyPrefix: string }
): RateLimitConfig {
  return {
    limit: parseEnvInt(`RATE_LIMIT_${envPrefix}_LIMIT`, defaults.limit),
    windowSeconds: parseEnvInt(`RATE_LIMIT_${envPrefix}_WINDOW`, defaults.windowSeconds),
    keyPrefix: defaults.keyPrefix,
  };
}

// Default rate limit configurations (configurable via env vars)
export const RATE_LIMITS = {
  // Auth endpoints - strict limits to prevent brute force
  get auth(): RateLimitConfig {
    return getRateLimitConfig('AUTH', { limit: 5, windowSeconds: 60, keyPrefix: 'rl:auth' });
  },

  // General API endpoints - moderate limits
  get api(): RateLimitConfig {
    return getRateLimitConfig('API', { limit: 100, windowSeconds: 60, keyPrefix: 'rl:api' });
  },

  // Upload endpoints - lower limits due to resource usage
  get upload(): RateLimitConfig {
    return getRateLimitConfig('UPLOAD', { limit: 20, windowSeconds: 60, keyPrefix: 'rl:upload' });
  },

  // AI endpoints - strict due to cost
  get ai(): RateLimitConfig {
    return getRateLimitConfig('AI', { limit: 30, windowSeconds: 60, keyPrefix: 'rl:ai' });
  },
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
  // If rate limiting is disabled, allow all requests
  if (!isRateLimitEnabled()) {
    return {
      allowed: true,
      remaining: config.limit,
      resetIn: config.windowSeconds,
      limit: config.limit,
      reason: null,
    };
  }

  const client = getRedis();

  // If Redis is not available, check fail mode
  if (!client) {
    const failMode = getFailMode();

    logWarning('Rate limiter Redis unavailable - no REDIS_URL configured', {
      componentName: 'RateLimiter',
      metadata: { identifier, failMode, keyPrefix: config.keyPrefix },
    });

    if (failMode === 'closed') {
      return {
        allowed: false,
        remaining: 0,
        resetIn: config.windowSeconds,
        limit: config.limit,
        reason: 'redis_unavailable',
      };
    }

    // Fail open - allow request
    return {
      allowed: true,
      remaining: config.limit,
      resetIn: config.windowSeconds,
      limit: config.limit,
      reason: null,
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
      reason: allowed ? null : 'rate_limit_exceeded',
    };
  } catch (error) {
    // On Redis error, check fail mode
    const failMode = getFailMode();

    logWarning('Rate limiter Redis error', {
      componentName: 'RateLimiter',
      metadata: {
        identifier,
        failMode,
        keyPrefix: config.keyPrefix,
        error: error instanceof Error ? error.message : String(error),
      },
    });

    if (failMode === 'closed') {
      return {
        allowed: false,
        remaining: 0,
        resetIn: config.windowSeconds,
        limit: config.limit,
        reason: 'redis_unavailable',
      };
    }

    // Fail open - allow request
    return {
      allowed: true,
      remaining: config.limit,
      resetIn: config.windowSeconds,
      limit: config.limit,
      reason: null,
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
