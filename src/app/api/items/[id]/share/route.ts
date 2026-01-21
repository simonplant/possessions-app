import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnership, parseJsonBody, ApiError } from '@/lib/api';
import { SharePurpose } from '@/db/schema/item-shares';

const factory = ServiceFactory.getInstance();
const itemShareService = factory.getItemShareService();
const inventoryService = factory.getInventoryService();
const historyService = factory.getHistoryService();

type RouteParams = { id: string };

// POST /api/items/[id]/share - Create a share link for an item
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const {
    purpose,
    recipientEmail,
    expiresInHours,
    maxViews,
    includePhotos,
    includeValue,
    includeLocation,
    includeHistory,
    includeDocuments,
  } = body;

  // Validate purpose if provided
  if (purpose && !Object.values(SharePurpose).includes(purpose as SharePurpose)) {
    return ApiError.badRequest('Invalid purpose. Must be one of: buyer, insurer, appraisal, other');
  }

  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  // Create the share
  const share = await itemShareService.createShare({
    itemId: params!.id,
    userId,
    purpose: purpose as SharePurpose | undefined,
    recipientEmail: recipientEmail as string | undefined,
    expiresInHours: expiresInHours as number | undefined,
    maxViews: maxViews as number | undefined,
    includePhotos: includePhotos as boolean | undefined,
    includeValue: includeValue as boolean | undefined,
    includeLocation: includeLocation as boolean | undefined,
    includeHistory: includeHistory as boolean | undefined,
    includeDocuments: includeDocuments as boolean | undefined,
  });

  // Record the share event in history
  await historyService.recordShared({
    itemId: params!.id,
    actorId: userId,
    shareId: share.id,
    purpose: purpose as string | undefined,
    recipientEmail: recipientEmail as string | undefined,
    expiresAt: share.expiresAt,
  });

  // Build the share URL
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const shareUrl = `${baseUrl}/share/${share.shareCode}`;

  return NextResponse.json({
    data: {
      id: share.id,
      shareCode: share.shareCode,
      shareUrl,
      expiresAt: share.expiresAt.toISOString(),
      maxViews: share.maxViews,
    },
    message: 'Share link created successfully',
  });
});

// GET /api/items/[id]/share - Get all shares for an item
export const GET = withAuth<RouteParams>(async (request, { userId }, params) => {
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const shares = await itemShareService.getItemShares(params!.id, userId);

  // Build share URLs
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const sharesWithUrls = shares.map((share) => ({
    ...share,
    shareUrl: `${baseUrl}/share/${share.shareCode}`,
    isExpired: new Date() > share.expiresAt,
    isExhausted: share.maxViews ? share.viewCount >= share.maxViews : false,
  }));

  return NextResponse.json({ data: sharesWithUrls });
});
