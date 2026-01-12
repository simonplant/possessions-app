import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';
import { withAuth, verifyOwnership, ApiError } from '@/lib/api';
import { ItemState } from '@/db/schema';

const inventoryService = new InventoryService(db);

type RouteParams = { id: string };

// POST /api/items/[id]/complete-draft - Complete a draft item (changes state from DRAFT to ACTIVE)
export const POST = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const { resource: verifiedItem } = ownership;

  // Check if item is in DRAFT state
  if (verifiedItem.state !== ItemState.DRAFT) {
    return ApiError.badRequest('Only draft items can be completed');
  }

  // Validate that required fields are filled
  if (!verifiedItem.name || verifiedItem.name === 'Unlabeled item') {
    return ApiError.badRequest('Please add a name before completing the draft');
  }

  // Update state to ACTIVE
  const updatedItem = await inventoryService.updateItem(params!.id, {
    state: ItemState.ACTIVE,
  });

  return NextResponse.json({ data: updatedItem });
});
