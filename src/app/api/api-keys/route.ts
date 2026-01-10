import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api/middleware';

/**
 * API Key Management
 * INT-001: REST API - External access to inventory
 *
 * GET /api/api-keys - List user's API keys
 * POST /api/api-keys - Create a new API key
 */

const factory = ServiceFactory.getInstance();
const apiKeyService = factory.getApiKeyService();
const stripeService = factory.getStripeService();

// GET /api/api-keys - List API keys (without revealing actual keys)
export const GET = withAuth(async (_request, { userId }) => {
  // Verify premium tier
  const subscription = await stripeService.getUserSubscription(userId);
  if (subscription.tier !== 'premium') {
    return NextResponse.json(
      { error: 'API access requires Premium subscription' },
      { status: 403 }
    );
  }

  const keys = await apiKeyService.getUserKeys(userId);

  const data = keys.map((key) => ({
    id: key.id,
    name: key.name,
    keyPrefix: key.keyPrefix,
    scope: key.scope,
    isActive: key.isActive,
    expiresAt: key.expiresAt,
    lastUsedAt: key.lastUsedAt,
    totalRequests: key.totalRequests,
    rateLimitPerMinute: key.rateLimitPerMinute,
    rateLimitPerHour: key.rateLimitPerHour,
    createdAt: key.createdAt,
  }));

  return NextResponse.json({ data });
});

// POST /api/api-keys - Create new API key
export const POST = withAuth(async (request, { userId }) => {
  // Verify premium tier
  const subscription = await stripeService.getUserSubscription(userId);
  if (subscription.tier !== 'premium') {
    return NextResponse.json(
      { error: 'API access requires Premium subscription' },
      { status: 403 }
    );
  }

  const parsed = await parseJsonBody<{
    name: string;
    scope?: 'read' | 'write' | 'read_write';
    expiresInDays?: number;
  }>(request);

  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate required fields
  if (!body.name || typeof body.name !== 'string' || body.name.trim() === '') {
    return ApiError.badRequest('name is required');
  }

  // Validate scope
  const validScopes = ['read', 'write', 'read_write'];
  if (body.scope && !validScopes.includes(body.scope)) {
    return ApiError.badRequest('scope must be one of: read, write, read_write');
  }

  // Validate expiration
  if (body.expiresInDays !== undefined && (body.expiresInDays < 1 || body.expiresInDays > 365)) {
    return ApiError.badRequest('expiresInDays must be between 1 and 365');
  }

  try {
    const generatedKey = await apiKeyService.generateKey({
      userId,
      name: body.name.trim(),
      scope: body.scope || 'read',
      expiresInDays: body.expiresInDays,
    });

    // Return the full key - this is the ONLY time it will be shown
    return NextResponse.json(
      {
        data: {
          id: generatedKey.id,
          key: generatedKey.key, // Full key - show only once!
          keyPrefix: generatedKey.keyPrefix,
          name: generatedKey.name,
          scope: generatedKey.scope,
          expiresAt: generatedKey.expiresAt,
          rateLimitPerMinute: generatedKey.rateLimitPerMinute,
          rateLimitPerHour: generatedKey.rateLimitPerHour,
        },
        message: 'API key created. Save the key now - it will not be shown again.',
      },
      { status: 201 }
    );
  } catch {
    return ApiError.internal('Failed to create API key');
  }
});
