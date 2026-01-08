import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';
import { withAuth, verifyOwnership, parseJsonBody } from '@/lib/api';

const inventoryService = new InventoryService(db);

type RouteParams = { id: string };

// POST /api/items/[id]/donate - Donate an item
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  const body = parsed.success ? parsed.data : {};

  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const recipient = body.recipient as string | undefined;
  const updatedItem = await inventoryService.donateItem({
    itemId: params!.id,
    recipient,
    actorId: userId,
    notes: body.notes as string | undefined,
  });

  return NextResponse.json({
    item: updatedItem,
    message: recipient ? `Item donated to ${recipient}` : 'Item donated',
  });
});
