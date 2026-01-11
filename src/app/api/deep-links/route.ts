import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api/middleware';
import { DeepLinkGenerationParams } from '@/services/deep-link';

/**
 * Deep Links API
 * INTEG-002: Deep linking service - Generate tracked links to partners
 *
 * POST /api/deep-links - Generate a new deep link
 * GET /api/deep-links - List user's deep links
 */

const factory = ServiceFactory.getInstance();
const deepLinkService = factory.getDeepLinkService();
const integrationService = factory.getIntegrationService();

// POST /api/deep-links - Generate a new deep link
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<{
    partnerId: string;
    templateId?: string;
    itemId?: string;
    inventoryContext?: {
      itemName?: string;
      category?: string;
      subCategory?: string;
      value?: number;
      quantity?: number;
      dimensions?: { length?: number; width?: number; height?: number; unit?: string };
      weight?: { value?: number; unit?: string };
    };
    sourceType?: string;
    sourceId?: string;
    placement?: string;
    campaignId?: string;
    expirationHours?: number;
    maxClicks?: number;
    customParams?: Record<string, string>;
  }>(request);

  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate required fields
  if (!body.partnerId || typeof body.partnerId !== 'string') {
    return ApiError.badRequest('partnerId is required');
  }

  // Verify partner exists and is active
  const partner = await integrationService.getPartner(body.partnerId);
  if (!partner || partner.status !== 'active') {
    return ApiError.notFound('Partner not found or not active');
  }

  // Check if user has this integration enabled
  const isEnabled = await integrationService.isIntegrationEnabled(userId, body.partnerId);
  if (!isEnabled) {
    return ApiError.badRequest('Integration is disabled for this user');
  }

  // Build generation params
  const params: DeepLinkGenerationParams = {
    partnerId: body.partnerId,
    templateId: body.templateId,
    userId,
    itemId: body.itemId,
    inventoryContext: body.inventoryContext,
    sourceType: body.sourceType,
    sourceId: body.sourceId,
    placement: body.placement,
    campaignId: body.campaignId,
    expirationHours: body.expirationHours,
    maxClicks: body.maxClicks,
    customParams: body.customParams,
  };

  try {
    const result = await deepLinkService.generateDeepLink(params);

    return NextResponse.json({
      data: {
        id: result.deepLink.id,
        shortCode: result.deepLink.shortCode,
        urls: result.urls,
        status: result.deepLink.status,
        expiresAt: result.deepLink.expiresAt,
        maxClicks: result.deepLink.maxClicks,
        createdAt: result.deepLink.createdAt,
      },
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes('not found') || error.message.includes('inactive')) {
        return ApiError.notFound(error.message);
      }
    }
    throw error;
  }
});

// GET /api/deep-links - List user's deep links
export const GET = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status') as 'active' | 'expired' | 'revoked' | 'exhausted' | null;
  const limit = parseInt(searchParams.get('limit') || '50', 10);
  const offset = parseInt(searchParams.get('offset') || '0', 10);

  const links = await deepLinkService.getUserLinks(userId, {
    status: status || undefined,
    limit: Math.min(limit, 100), // Cap at 100
    offset,
  });

  return NextResponse.json({
    data: links.map((link) => ({
      id: link.id,
      shortCode: link.shortCode,
      partnerId: link.partnerId,
      webUrl: link.webUrl,
      iosUrl: link.iosUrl,
      androidUrl: link.androidUrl,
      status: link.status,
      clickCount: link.clickCount,
      maxClicks: link.maxClicks,
      expiresAt: link.expiresAt,
      lastClickedAt: link.lastClickedAt,
      itemId: link.itemId,
      inventoryContext: link.inventoryContext,
      createdAt: link.createdAt,
    })),
    meta: {
      limit,
      offset,
      hasMore: links.length === limit,
    },
  });
});
