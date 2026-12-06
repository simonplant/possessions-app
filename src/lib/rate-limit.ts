/**
 * Rate Limiting
 *
 * In-memory fixed-window rate limiter for API protection (single process).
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
 * - RATE_LIMIT_OAUTH_LIMIT: Max OAuth requests per IP per window (default: 60)
 * - RATE_LIMIT_OAUTH_WINDOW: OAuth window in seconds (default: 60)
 * - RATE_LIMIT_ENABLED: Set to "false" to disable rate limiting (default: true)
 */

export interface RateLimitConfig {
  /** Maximum requests allowed in the window */
  limit: number;
  /** Window size in seconds */
  windowSeconds: number;
  /** Key prefix */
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

  // View-link files, per IP: a place view loads one thumbnail per item.
  get view(): RateLimitConfig {
    return getRateLimitConfig('VIEW', { limit: 600, windowSeconds: 60, keyPrefix: 'rl:view' });
  },

  // AI endpoints - strict due to cost
  get ai(): RateLimitConfig {
    return getRateLimitConfig('AI', { limit: 30, windowSeconds: 60, keyPrefix: 'rl:ai' });
  },

  // OAuth endpoints, per IP (R10). Claude's traffic shares one /21: raise this when many users connect.
  get oauth(): RateLimitConfig {
    return getRateLimitConfig('OAUTH', { limit: 60, windowSeconds: 60, keyPrefix: 'rl:oauth' });
  },
} as const;

const store = new Map<string, { count: number; resetAt: number }>();
let lastCleanup = Date.now();

function cleanupStore(now: number): void {
  for (const [key, value] of store) {
    if (value.resetAt <= now) {
      store.delete(key);
    }
  }
}

/**
 * Check rate limit for a given identifier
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
  if (!isRateLimitEnabled()) {
    return {
      allowed: true,
      remaining: config.limit,
      resetIn: config.windowSeconds,
      limit: config.limit,
    };
  }

  const now = Date.now();
  if (now - lastCleanup > 60000) {
    cleanupStore(now);
    lastCleanup = now;
  }

  const key = `${config.keyPrefix ?? 'rl'}:${identifier}`;
  const existing = store.get(key);

  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + config.windowSeconds * 1000 });
    return {
      allowed: config.limit >= 1,
      remaining: Math.max(0, config.limit - 1),
      resetIn: config.windowSeconds,
      limit: config.limit,
    };
  }

  existing.count++;
  return {
    allowed: existing.count <= config.limit,
    remaining: Math.max(0, config.limit - existing.count),
    resetIn: Math.ceil((existing.resetAt - now) / 1000),
    limit: config.limit,
  };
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

/** Proxies between the client and the app that append to `X-Forwarded-For` (`TRUSTED_PROXY_HOPS`, default 1). */
export function trustedProxyHops(): number {
  const raw = process.env.TRUSTED_PROXY_HOPS ?? '';
  return /^\d+$/.test(raw) ? Number(raw) : 1;
}

/**
 * The client address: the `X-Forwarded-For` entry `TRUSTED_PROXY_HOPS` places from the right, the one the nearest
 * trusted proxy appended, so a client-forged prefix never changes it. A shorter header gives its leftmost entry.
 * With 0 hops the app faces clients directly and forwarded headers are ignored.
 */
export function getClientIdentifier(request: Request): string {
  const hops = trustedProxyHops();
  if (hops > 0) {
    const chain = (request.headers.get('x-forwarded-for') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (chain.length) return chain[Math.max(0, chain.length - hops)];
    const realIp = request.headers.get('x-real-ip');
    if (realIp) return realIp;
  }
  // No usable address: a hash of user-agent and accept headers.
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
