import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';
import { withAuth, verifyOwnership, parseJsonBody } from '@/lib/api';

const inventoryService = new InventoryService(db);

type RouteParams = { id: string };

// POST /api/items/[id]/return - Return a loaned item
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const updatedItem = await inventoryService.returnItem({
    itemId: params!.id,
    actorId: userId,
    toBuildingId: body.toBuildingId as string | undefined,
    toLocationId: body.toLocationId as string | undefined,
    notes: body.notes as string | undefined,
  });

  return NextResponse.json({
    item: updatedItem,
    message: 'Item returned successfully',
  });
});
