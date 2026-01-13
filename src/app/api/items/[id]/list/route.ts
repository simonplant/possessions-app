import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';
import { withAuth, verifyOwnership, parseJsonBody, ApiError } from '@/lib/api';
import { validateListingUrl } from '@/lib/url-validation';

const inventoryService = new InventoryService(db);

type RouteParams = { id: string };

// POST /api/items/[id]/list - List an item for sale
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const { platform, price, listingUrl, notes } = body;

  if (!platform || typeof platform !== 'string') {
    return ApiError.badRequest('platform is required');
  }

  if (price === undefined || typeof price !== 'number' || price < 0) {
    return ApiError.badRequest('price must be a non-negative number');
  }

  // Validate listing URL if provided
  if (listingUrl !== undefined && listingUrl !== null && listingUrl !== '') {
    if (typeof listingUrl !== 'string') {
      return ApiError.badRequest('listingUrl must be a string');
    }
    const urlValidation = validateListingUrl(listingUrl);
    if (!urlValidation.valid) {
      return ApiError.badRequest(urlValidation.error!);
    }
  }

  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const updatedItem = await inventoryService.listItem({
    itemId: params!.id,
    platform,
    price,
    listingUrl: listingUrl as string | undefined,
    actorId: userId,
    notes: notes as string | undefined,
  });

  return NextResponse.json({
    item: updatedItem,
    message: `Item listed on ${platform} for $${price}`,
  });
});
