import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api/middleware';

/**
 * API Key Management by ID
 * INT-001: REST API - External access to inventory
 *
 * GET /api/api-keys/:id - Get API key details
 * DELETE /api/api-keys/:id - Revoke/delete API key
 */

const factory = ServiceFactory.getInstance();
const apiKeyService = factory.getApiKeyService();
const stripeService = factory.getStripeService();

// Helper to extract ID from URL
function getIdFromUrl(request: NextRequest): string {
  const parts = request.nextUrl.pathname.split('/');
  return parts[parts.length - 1];
}

// GET /api/api-keys/:id - Get key details
export const GET = withAuth(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);
    // Verify premium tier
    const subscription = await stripeService.getUserSubscription(userId);
    if (subscription.tier !== 'premium') {
      return NextResponse.json(
        { error: 'API access requires Premium subscription' },
        { status: 403 }
      );
    }

    const keys = await apiKeyService.getUserKeys(userId);
    const key = keys.find((k) => k.id === id);

    if (!key) {
      return ApiError.notFound('API key');
    }

    return NextResponse.json({
      data: {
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
      },
    });
  }
);

// DELETE /api/api-keys/:id - Revoke key
export const DELETE = withAuth(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);
    // Verify premium tier
    const subscription = await stripeService.getUserSubscription(userId);
    if (subscription.tier !== 'premium') {
      return NextResponse.json(
        { error: 'API access requires Premium subscription' },
        { status: 403 }
      );
    }

    const deleted = await apiKeyService.deleteKey(id, userId);

    if (!deleted) {
      return ApiError.notFound('API key');
    }

    return NextResponse.json({
      data: { deleted: true },
    });
  }
);
