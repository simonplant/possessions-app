import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';
import { withAuth, verifyOwnership, parseJsonBody, ApiError } from '@/lib/api';

const inventoryService = new InventoryService(db);

type RouteParams = { id: string };

// POST /api/items/[id]/sold - Mark a listed item as sold
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const { soldPrice, notes } = body;

  if (soldPrice === undefined || typeof soldPrice !== 'number' || soldPrice < 0) {
    return ApiError.badRequest('soldPrice must be a non-negative number');
  }

  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const updatedItem = await inventoryService.markItemSold({
    itemId: params!.id,
    soldPrice,
    actorId: userId,
    notes: notes as string | undefined,
  });

  return NextResponse.json({
    item: updatedItem,
    message: `Item sold for $${soldPrice}`,
  });
});
