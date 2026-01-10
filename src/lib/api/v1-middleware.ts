import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { ApiKeyService, ApiKeyScope } from '@/services/api-key';
import { logError } from '@/lib/error-logger';

/**
 * API v1 Middleware
 * INT-001: REST API - External access to inventory
 *
 * Provides:
 * - API key authentication via Bearer token or X-API-Key header
 * - Rate limiting enforcement
 * - Scope-based authorization
 * - Standard error responses
 */

// Context passed to v1 API handlers
export interface ApiV1Context {
  userId: string;
  apiKeyId: string;
  scope: ApiKeyScope;
}

export type ApiV1Handler = (
  request: NextRequest,
  context: ApiV1Context
) => Promise<NextResponse>;

// Standard API v1 error responses
export const ApiV1Error = {
  unauthorized: (message = 'Unauthorized') =>
    NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message } },
      {
        status: 401,
        headers: {
          'WWW-Authenticate': 'Bearer realm="api"',
        },
      }
    ),

  forbidden: (message = 'Forbidden') =>
    NextResponse.json({ error: { code: 'FORBIDDEN', message } }, { status: 403 }),

  notFound: (resource = 'Resource') =>
    NextResponse.json(
      { error: { code: 'NOT_FOUND', message: `${resource} not found` } },
      { status: 404 }
    ),

  badRequest: (message = 'Bad request', details?: Record<string, unknown>) =>
    NextResponse.json(
      { error: { code: 'BAD_REQUEST', message, details } },
      { status: 400 }
    ),

  rateLimited: (retryAfter: number, limit: number) =>
    NextResponse.json(
      {
        error: {
          code: 'RATE_LIMITED',
          message: 'Rate limit exceeded',
          retryAfter,
          limit,
        },
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(retryAfter),
          'X-RateLimit-Limit': String(limit),
          'X-RateLimit-Remaining': '0',
        },
      }
    ),

  internal: (message = 'Internal server error') =>
    NextResponse.json({ error: { code: 'INTERNAL_ERROR', message } }, { status: 500 }),
};

/**
 * Extract API key from request
 * Supports both Authorization: Bearer <key> and X-API-Key: <key>
 */
function extractApiKey(request: NextRequest): string | null {
  // Check Authorization header first
  const authHeader = request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }

  // Fall back to X-API-Key header
  const apiKeyHeader = request.headers.get('x-api-key');
  return apiKeyHeader || null;
}

/**
 * Get Redis client for rate limiting
 * Uses a lazy import to avoid issues during build
 */
async function getRedisClient() {
  // Import dynamically to avoid build-time issues
  const { redisClient } = await import('@/lib/queue/connection');
  return redisClient;
}

/**
 * Wrap an API v1 handler with authentication, rate limiting, and error handling
 */
export function withApiKey(
  handler: ApiV1Handler,
  options: {
    requiredScope?: 'read' | 'write';
  } = {}
): (request: NextRequest) => Promise<NextResponse> {
  return async (request: NextRequest) => {
    const factory = ServiceFactory.getInstance();
    const apiKeyService = factory.getApiKeyService();

    try {
      // Extract API key
      const apiKey = extractApiKey(request);
      if (!apiKey) {
        return ApiV1Error.unauthorized('Missing API key');
      }

      // Validate API key
      const validation = await apiKeyService.validateKey(apiKey);
      if (!validation.valid) {
        return ApiV1Error.unauthorized(validation.error || 'Invalid API key');
      }

      const { userId, scope } = validation;

      // Check scope permissions
      if (options.requiredScope && !ApiKeyService.scopeAllows(scope!, options.requiredScope)) {
        return ApiV1Error.forbidden(
          `This operation requires '${options.requiredScope}' permission`
        );
      }

      // Get API key ID for rate limiting
      // We need to find it by looking up the key again (could optimize this)
      const keysForUser = await apiKeyService.getUserKeys(userId!);
      const matchingKey = keysForUser.find((k) => k.keyPrefix === apiKey.substring(0, 8));

      if (!matchingKey) {
        return ApiV1Error.unauthorized('Invalid API key');
      }

      // Check rate limits
      try {
        const redis = await getRedisClient();
        const rateLimitResult = await apiKeyService.checkRateLimit(matchingKey.id, redis);

        if (!rateLimitResult.allowed) {
          const retryAfter = Math.ceil((rateLimitResult.resetAt.getTime() - Date.now()) / 1000);
          return ApiV1Error.rateLimited(retryAfter, rateLimitResult.limit);
        }

        // Record usage
        await apiKeyService.recordUsage(matchingKey.id);

        // Call the handler
        const response = await handler(request, {
          userId: userId!,
          apiKeyId: matchingKey.id,
          scope: scope!,
        });

        // Add rate limit headers to response
        const headers = new Headers(response.headers);
        headers.set('X-RateLimit-Limit', String(rateLimitResult.limit));
        headers.set('X-RateLimit-Remaining', String(rateLimitResult.remaining));
        headers.set(
          'X-RateLimit-Reset',
          String(Math.ceil(rateLimitResult.resetAt.getTime() / 1000))
        );

        return new NextResponse(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
      } catch (redisError) {
        // If Redis is unavailable, log but continue (fail open for rate limiting)
        logError(redisError, {
          userAction: 'API rate limit check',
          route: request.nextUrl.pathname,
          environment: 'server',
        });

        // Record usage without rate limiting
        await apiKeyService.recordUsage(matchingKey.id);

        return handler(request, {
          userId: userId!,
          apiKeyId: matchingKey.id,
          scope: scope!,
        });
      }
    } catch (error) {
      logError(error, {
        userAction: `API v1 ${request.method}`,
        route: request.nextUrl.pathname,
        environment: 'server',
      });
      return ApiV1Error.internal('An error occurred processing your request');
    }
  };
}

/**
 * Parse and validate request body as JSON for v1 API
 */
export async function parseV1JsonBody<T>(
  request: NextRequest
): Promise<{ success: true; data: T } | { success: false; response: NextResponse }> {
  try {
    const data = await request.json();
    return { success: true, data: data as T };
  } catch {
    return { success: false, response: ApiV1Error.badRequest('Invalid JSON body') };
  }
}

/**
 * Standard success response wrapper for v1 API
 */
export function apiV1Success<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ data }, { status });
}

/**
 * Standard paginated response wrapper for v1 API
 */
export function apiV1Paginated<T>(
  data: T[],
  pagination: {
    page: number;
    limit: number;
    total: number;
    hasMore: boolean;
  }
): NextResponse {
  return NextResponse.json({
    data,
    pagination,
  });
}
