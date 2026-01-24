import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { ShareScope } from '@/db/schema';

const factory = ServiceFactory.getInstance();
const inventoryShareService = factory.getInventoryShareService();

// POST /api/inventory-shares - Create a new inventory share
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const {
    scope,
    itemId,
    locationId,
    name,
    recipientName,
    recipientEmail,
    expiresInHours,
    maxViews,
    includePhotos,
    includeValues,
    includeLocations,
    includeNotes,
  } = body;

  // Validate scope
  if (!scope || !Object.values(ShareScope).includes(scope as ShareScope)) {
    return ApiError.badRequest('Invalid scope. Must be one of: item, location, all');
  }

  try {
    const share = await inventoryShareService.createShare({
      userId,
      scope: scope as ShareScope,
      itemId: itemId as string | undefined,
      locationId: locationId as string | undefined,
      name: name as string | undefined,
      recipientName: recipientName as string | undefined,
      recipientEmail: recipientEmail as string | undefined,
      expiresInHours: expiresInHours as number | undefined,
      maxViews: maxViews as number | undefined,
      includePhotos: includePhotos as boolean | undefined,
      includeValues: includeValues as boolean | undefined,
      includeLocations: includeLocations as boolean | undefined,
      includeNotes: includeNotes as boolean | undefined,
    });

    // Build the share URL
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const shareUrl = `${baseUrl}/view/${share.shareCode}`;

    return NextResponse.json({
      data: {
        id: share.id,
        shareCode: share.shareCode,
        shareUrl,
        scope: share.scope,
        expiresAt: share.expiresAt?.toISOString() || null,
        maxViews: share.maxViews,
        createdAt: share.createdAt.toISOString(),
      },
      message: 'Share link created successfully',
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'Item not found' || error.message === 'Location not found') {
        return ApiError.notFound(error.message);
      }
      if (error.message.includes('is required')) {
        return ApiError.badRequest(error.message);
      }
    }
    throw error;
  }
});

// GET /api/inventory-shares - Get all shares for the user
export const GET = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const activeOnly = searchParams.get('active') === 'true';

  const shares = activeOnly
    ? await inventoryShareService.getActiveUserShares(userId)
    : await inventoryShareService.getUserShares(userId);

  // Build share URLs and add status
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const sharesWithUrls = shares.map((share) => ({
    ...share,
    shareUrl: `${baseUrl}/view/${share.shareCode}`,
    isExpired: share.expiresAt ? new Date() > share.expiresAt : false,
    isExhausted: share.maxViews ? share.viewCount >= share.maxViews : false,
    createdAt: share.createdAt.toISOString(),
    updatedAt: share.updatedAt.toISOString(),
    expiresAt: share.expiresAt?.toISOString() || null,
    lastViewedAt: share.lastViewedAt?.toISOString() || null,
    revokedAt: share.revokedAt?.toISOString() || null,
  }));

  return NextResponse.json({ data: sharesWithUrls });
});
