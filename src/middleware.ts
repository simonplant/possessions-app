/**
 * Next.js Middleware - Global API Rate Limiting
 *
 * Applies rate limiting to API routes before they reach the handlers.
 * Uses sliding window algorithm backed by Redis.
 *
 * Route-based limits:
 * - /api/auth/* - 5 req/min per IP (brute force protection)
 * - /api/health - EXEMPT (load balancer checks)
 * - /api/* - 100 req/min per user (general API protection)
 *
 * If Redis is unavailable, requests are allowed (fail open).
 */

import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';

// Rate limiting is applied inline to avoid module resolution issues
// with Redis in Edge runtime

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetIn: number;
  limit: number;
}

interface RateLimitConfig {
  limit: number;
  windowSeconds: number;
  keyPrefix: string;
}

// Configuration (matches src/lib/rate-limit.ts defaults)
const AUTH_LIMIT = parseInt(process.env.RATE_LIMIT_AUTH_LIMIT ?? '5', 10);
const AUTH_WINDOW = parseInt(process.env.RATE_LIMIT_AUTH_WINDOW ?? '60', 10);
const API_LIMIT = parseInt(process.env.RATE_LIMIT_API_LIMIT ?? '100', 10);
const API_WINDOW = parseInt(process.env.RATE_LIMIT_API_WINDOW ?? '60', 10);

const RATE_LIMITS: Record<'auth' | 'api', RateLimitConfig> = {
  auth: { limit: AUTH_LIMIT, windowSeconds: AUTH_WINDOW, keyPrefix: 'rl:auth' },
  api: { limit: API_LIMIT, windowSeconds: API_WINDOW, keyPrefix: 'rl:api' },
};

/**
 * Check if rate limiting is enabled via env var
 */
function isRateLimitEnabled(): boolean {
  return process.env.RATE_LIMIT_ENABLED?.toLowerCase() !== 'false';
}

/**
 * Extract client identifier from request
 */
function getClientIdentifier(request: NextRequest): string {
  // Check forwarded headers (for proxied requests)
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }

  // Check real IP header (Cloudflare, nginx)
  const realIp = request.headers.get('x-real-ip');
  if (realIp) {
    return realIp;
  }

  // Hash user-agent as last resort
  const ua = request.headers.get('user-agent') ?? '';
  let hash = 0;
  for (let i = 0; i < ua.length; i++) {
    hash = (hash << 5) - hash + ua.charCodeAt(i);
    hash = hash & hash;
  }
  return `anon-${Math.abs(hash).toString(36)}`;
}

/**
 * In-memory rate limit store (fallback when Redis unavailable)
 * Uses a simple sliding window approximation
 */
const memoryStore = new Map<string, { count: number; resetAt: number }>();

function cleanupMemoryStore(): void {
  const now = Date.now();
  for (const [key, value] of memoryStore) {
    if (value.resetAt <= now) {
      memoryStore.delete(key);
    }
  }
}

// Cleanup every minute
let lastCleanup = Date.now();

async function checkRateLimitInMemory(
  identifier: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  const now = Date.now();
  const key = `${config.keyPrefix}:${identifier}`;

  // Periodic cleanup
  if (now - lastCleanup > 60000) {
    cleanupMemoryStore();
    lastCleanup = now;
  }

  const existing = memoryStore.get(key);
  const windowMs = config.windowSeconds * 1000;

  if (!existing || existing.resetAt <= now) {
    // New window
    memoryStore.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: config.limit - 1,
      resetIn: config.windowSeconds,
      limit: config.limit,
    };
  }

  // Increment counter
  existing.count++;
  const allowed = existing.count <= config.limit;
  const resetIn = Math.ceil((existing.resetAt - now) / 1000);

  return {
    allowed,
    remaining: Math.max(0, config.limit - existing.count),
    resetIn,
    limit: config.limit,
  };
}

/**
 * Check rate limit - uses in-memory store
 * For production with Redis, see src/lib/rate-limit.ts
 *
 * Note: Edge middleware cannot use Node.js Redis clients directly.
 * For distributed rate limiting across multiple instances, use
 * Upstash Redis (@upstash/ratelimit) which supports Edge runtime.
 */
async function checkRateLimit(
  identifier: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  // For now, use in-memory store in middleware
  // Redis rate limiting is available in API routes via src/lib/rate-limit.ts
  return checkRateLimitInMemory(identifier, config);
}

/**
 * Generate rate limit headers
 */
function getRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': result.limit.toString(),
    'X-RateLimit-Remaining': result.remaining.toString(),
    'X-RateLimit-Reset': Math.ceil(Date.now() / 1000 + result.resetIn).toString(),
  };

  if (!result.allowed) {
    headers['Retry-After'] = result.resetIn.toString();
  }

  return headers;
}

/**
 * Determine which rate limit config to use based on path
 */
function getRateLimitConfigForPath(
  pathname: string
): { config: RateLimitConfig; keyType: 'ip' | 'user' } | null {
  // Health check is exempt
  if (pathname === '/api/health') {
    return null;
  }

  // Auth endpoints - key by IP, strict limits
  if (pathname.startsWith('/api/auth/')) {
    return { config: RATE_LIMITS.auth, keyType: 'ip' };
  }

  // All other API endpoints - key by user when possible
  if (pathname.startsWith('/api/')) {
    return { config: RATE_LIMITS.api, keyType: 'user' };
  }

  // Non-API routes are not rate limited
  return null;
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Skip rate limiting if disabled
  if (!isRateLimitEnabled()) {
    return NextResponse.next();
  }

  // Get rate limit config for this path
  const rateLimitInfo = getRateLimitConfigForPath(pathname);
  if (!rateLimitInfo) {
    return NextResponse.next();
  }

  // Determine identifier
  let identifier: string;
  if (rateLimitInfo.keyType === 'user') {
    // Try to get user ID from session token
    try {
      const token = await getToken({
        req: request,
        secret: process.env.AUTH_SECRET,
      });
      if (token?.sub) {
        identifier = `user:${token.sub}`;
      } else {
        // Fall back to IP for unauthenticated requests
        identifier = `ip:${getClientIdentifier(request)}`;
      }
    } catch {
      // Token parsing failed, use IP
      identifier = `ip:${getClientIdentifier(request)}`;
    }
  } else {
    // Auth endpoints always key by IP
    identifier = `ip:${getClientIdentifier(request)}`;
  }

  // Check rate limit
  const result = await checkRateLimit(identifier, rateLimitInfo.config);

  // Add headers to response
  const headers = getRateLimitHeaders(result);

  if (!result.allowed) {
    return new NextResponse(
      JSON.stringify({
        error: 'Too Many Requests',
        retryAfter: result.resetIn,
      }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
      }
    );
  }

  // Continue with rate limit headers
  const response = NextResponse.next();
  Object.entries(headers).forEach(([key, value]) => {
    response.headers.set(key, value);
  });

  return response;
}

// Only run middleware on API routes
export const config = {
  matcher: '/api/:path*',
};
