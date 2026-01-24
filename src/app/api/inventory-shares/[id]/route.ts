import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryShareService = factory.getInventoryShareService();

type RouteParams = { id: string };

// GET /api/inventory-shares/[id] - Get a specific share
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const share = await inventoryShareService.getShareById(params!.id, userId);

  if (!share) {
    return ApiError.notFound('Share not found');
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  return NextResponse.json({
    data: {
      ...share,
      shareUrl: `${baseUrl}/view/${share.shareCode}`,
      isExpired: share.expiresAt ? new Date() > share.expiresAt : false,
      isExhausted: share.maxViews ? share.viewCount >= share.maxViews : false,
      createdAt: share.createdAt.toISOString(),
      updatedAt: share.updatedAt.toISOString(),
      expiresAt: share.expiresAt?.toISOString() || null,
      lastViewedAt: share.lastViewedAt?.toISOString() || null,
      revokedAt: share.revokedAt?.toISOString() || null,
    },
  });
});

// PATCH /api/inventory-shares/[id] - Update share settings
export const PATCH = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const {
    name,
    recipientName,
    recipientEmail,
    expiresAt,
    maxViews,
    includePhotos,
    includeValues,
    includeLocations,
    includeNotes,
  } = body;

  const updated = await inventoryShareService.updateShare(params!.id, userId, {
    name: name as string | undefined,
    recipientName: recipientName as string | undefined,
    recipientEmail: recipientEmail as string | undefined,
    expiresAt: expiresAt ? new Date(expiresAt as string) : undefined,
    maxViews: maxViews as number | undefined,
    includePhotos: includePhotos as boolean | undefined,
    includeValues: includeValues as boolean | undefined,
    includeLocations: includeLocations as boolean | undefined,
    includeNotes: includeNotes as boolean | undefined,
  });

  if (!updated) {
    return ApiError.notFound('Share not found');
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  return NextResponse.json({
    data: {
      ...updated,
      shareUrl: `${baseUrl}/view/${updated.shareCode}`,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
      expiresAt: updated.expiresAt?.toISOString() || null,
      lastViewedAt: updated.lastViewedAt?.toISOString() || null,
      revokedAt: updated.revokedAt?.toISOString() || null,
    },
    message: 'Share updated successfully',
  });
});

// DELETE /api/inventory-shares/[id] - Delete a share
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const deleted = await inventoryShareService.deleteShare(params!.id, userId);

  if (!deleted) {
    return ApiError.notFound('Share not found');
  }

  return NextResponse.json({ success: true, message: 'Share deleted successfully' });
});
