import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { Session } from 'next-auth';
import { logError } from '@/lib/error-logger';
import {
  checkRateLimit,
  getClientIdentifier,
  getRateLimitHeaders,
  type RateLimitConfig,
} from '@/lib/rate-limit';
import { validateUUID } from '@/lib/uuid-validation';

/**
 * API Middleware Helpers
 *
 * Consolidates common patterns for authentication, ownership verification,
 * and error handling across API routes.
 */

// Types for authenticated handlers
export type AuthenticatedContext = {
  session: Session;
  userId: string;
};

export type AuthenticatedHandler<T = unknown> = (
  request: NextRequest,
  context: AuthenticatedContext,
  params?: T
) => Promise<NextResponse>;

// Standard error responses
export const ApiError = {
  unauthorized: () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),

  forbidden: (message = 'Forbidden') => NextResponse.json({ error: message }, { status: 403 }),

  notFound: (resource = 'Resource') =>
    NextResponse.json({ error: `${resource} not found` }, { status: 404 }),

  badRequest: (message = 'Bad request', fields?: string[]) =>
    NextResponse.json(
      { error: message, ...(fields && { fields }) },
      { status: 400 }
    ),

  conflict: (message = 'Resource already exists', existingId?: string) =>
    NextResponse.json(
      { error: message, code: 'CONFLICT', ...(existingId && { existingId }) },
      { status: 409 }
    ),

  internal: (message = 'Internal server error') =>
    NextResponse.json({ error: message }, { status: 500 }),
};

/**
 * Wraps an API handler with authentication.
 * Returns 401 if user is not authenticated.
 *
 * @example
 * export const GET = withAuth(async (request, { userId }) => {
 *   const items = await inventoryService.getUserItems(userId);
 *   return NextResponse.json({ items });
 * });
 */
export function withAuth<T = unknown>(
  handler: AuthenticatedHandler<T>
): (request: NextRequest, context?: { params?: Promise<T> }) => Promise<NextResponse> {
  return async (request: NextRequest, context?: { params?: Promise<T> }) => {
    let userId: string | undefined;
    try {
      const session = await auth();

      if (!session?.user?.id) {
        return ApiError.unauthorized();
      }

      userId = session.user.id;
      const params = context?.params ? await context.params : undefined;

      return handler(request, { session, userId }, params);
    } catch (error) {
      logError(error, {
        userId,
        userAction: `API ${request.method}`,
        route: request.nextUrl.pathname,
        environment: 'server',
        metadata: {
          method: request.method,
          url: request.url,
        },
      });
      return ApiError.internal();
    }
  };
}

/**
 * Ownership verification result
 */
export type OwnershipResult<T> =
  | { success: true; resource: T }
  | { success: false; response: NextResponse };

/**
 * Verifies resource ownership with 404 masking (recommended for security).
 * Returns 404 for both missing resources and unauthorized access.
 *
 * @example
 * const result = verifyOwnership(item, item?.userId, userId, 'Item');
 * if (!result.success) return result.response;
 * const { resource } = result;
 */
export function verifyOwnership<T>(
  resource: T | null | undefined,
  resourceUserId: string | null | undefined,
  currentUserId: string,
  resourceName = 'Resource'
): OwnershipResult<T> {
  if (!resource || resourceUserId !== currentUserId) {
    return { success: false, response: ApiError.notFound(resourceName) };
  }
  return { success: true, resource };
}

/**
 * Verifies resource ownership with explicit 403 for unauthorized access.
 * Use when you want to distinguish between not-found and forbidden.
 *
 * @example
 * const result = verifyOwnershipExplicit(container, container?.userId, userId, 'Container');
 * if (!result.success) return result.response;
 */
export function verifyOwnershipExplicit<T>(
  resource: T | null | undefined,
  resourceUserId: string | null | undefined,
  currentUserId: string,
  resourceName = 'Resource'
): OwnershipResult<T> {
  if (!resource) {
    return { success: false, response: ApiError.notFound(resourceName) };
  }
  if (resourceUserId !== currentUserId) {
    return { success: false, response: ApiError.forbidden() };
  }
  return { success: true, resource };
}

/**
 * Wraps handler execution with standardized error catching.
 *
 * @example
 * return withErrorHandling('fetching items', async () => {
 *   const items = await service.getItems();
 *   return NextResponse.json({ items });
 * });
 */
export async function withErrorHandling(
  operation: string,
  handler: () => Promise<NextResponse>
): Promise<NextResponse> {
  try {
    return await handler();
  } catch (error) {
    // Log with full context for debugging
    logError(error, {
      userAction: operation,
      environment: 'server',
    });

    // Return generic message to client (security: avoid leaking internal details)
    return ApiError.internal('An error occurred processing your request');
  }
}

/**
 * Parse and validate request body as JSON.
 * Returns the parsed body or an error response.
 */
export async function parseJsonBody<T>(
  request: NextRequest
): Promise<{ success: true; data: T } | { success: false; response: NextResponse }> {
  try {
    const data = await request.json();
    return { success: true, data: data as T };
  } catch {
    return { success: false, response: ApiError.badRequest('Invalid JSON body') };
  }
}

/**
 * Extract route params with type safety.
 * Handles the async params pattern in Next.js 15+.
 */
export async function getRouteParams<T extends Record<string, string>>(
  params: Promise<T> | T | undefined
): Promise<T | null> {
  if (!params) return null;
  return params instanceof Promise ? await params : params;
}

/**
 * Wraps an API handler with rate limiting.
 * Returns 429 Too Many Requests when limit is exceeded.
 *
 * @example
 * export const POST = withRateLimit(RATE_LIMITS.auth, async (request) => {
 *   // Handle login attempt
 * });
 */
export function withRateLimit<T = unknown>(
  config: RateLimitConfig,
  handler: (
    request: NextRequest,
    context?: { params?: Promise<T> }
  ) => Promise<NextResponse>
): (request: NextRequest, context?: { params?: Promise<T> }) => Promise<NextResponse> {
  return async (request: NextRequest, context?: { params?: Promise<T> }) => {
    const identifier = getClientIdentifier(request);
    const result = await checkRateLimit(identifier, config);

    // Add rate limit headers to all responses
    const headers = getRateLimitHeaders(result);

    if (!result.allowed) {
      const errorMessage =
        result.reason === 'redis_unavailable'
          ? 'Service temporarily unavailable. Please try again later.'
          : 'Too Many Requests';

      return NextResponse.json(
        {
          error: errorMessage,
          code: result.reason === 'redis_unavailable' ? 'SERVICE_UNAVAILABLE' : 'RATE_LIMITED',
          retryAfter: result.resetIn,
        },
        {
          status: result.reason === 'redis_unavailable' ? 503 : 429,
          headers,
        }
      );
    }

    // Call the actual handler
    const response = await handler(request, context);

    // Add rate limit headers to successful responses
    Object.entries(headers).forEach(([key, value]) => {
      response.headers.set(key, value);
    });

    return response;
  };
}

/**
 * Combines authentication and rate limiting.
 * Checks rate limit first (before auth to prevent auth bypass attacks).
 *
 * @example
 * export const POST = withAuthAndRateLimit(RATE_LIMITS.api, async (request, { userId }) => {
 *   // Handle authenticated request
 * });
 */
export function withAuthAndRateLimit<T = unknown>(
  config: RateLimitConfig,
  handler: AuthenticatedHandler<T>
): (request: NextRequest, context?: { params?: Promise<T> }) => Promise<NextResponse> {
  return withRateLimit(config, withAuth(handler));
}

// Re-export rate limit configs for convenience
export { RATE_LIMITS } from '@/lib/rate-limit';

/**
 * UUID validation result for API routes
 */
export type UUIDParamResult =
  | { success: true; id: string }
  | { success: false; response: NextResponse };

/**
 * Validates a UUID route parameter.
 * Returns 400 Bad Request for invalid UUIDs, preventing unnecessary database queries.
 *
 * SEC-015: Add UUID validation on query parameters
 *
 * @example
 * const result = validateUUIDParam(params?.id, 'id');
 * if (!result.success) return result.response;
 * const item = await inventoryService.getItem(result.id);
 */
export function validateUUIDParam(
  value: unknown,
  paramName = 'id'
): UUIDParamResult {
  const validation = validateUUID(value, paramName);
  if (!validation.valid) {
    return { success: false, response: ApiError.badRequest(validation.error) };
  }
  return { success: true, id: validation.value };
}

// Re-export UUID validation utilities for convenience
export { isValidUUID, validateUUID, type UUIDValidationResult } from '@/lib/uuid-validation';
