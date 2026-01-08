import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';
import { withAuth, verifyOwnership, parseJsonBody, ApiError } from '@/lib/api';

const inventoryService = new InventoryService(db);

type RouteParams = { id: string };

// POST /api/items/[id]/loan - Loan an item to someone
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const { loanedTo, expectedReturnDate, notes } = body;

  if (!loanedTo || typeof loanedTo !== 'string') {
    return ApiError.badRequest('loanedTo is required');
  }

  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const updatedItem = await inventoryService.loanItem({
    itemId: params!.id,
    loanedTo,
    expectedReturnDate: expectedReturnDate as string | undefined,
    actorId: userId,
    notes: notes as string | undefined,
  });

  return NextResponse.json({
    item: updatedItem,
    message: `Item loaned to ${loanedTo}`,
  });
});
