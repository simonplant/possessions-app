import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';
import { DataCurrencyService } from '@/services/data-currency';
import { withAuth, verifyOwnership, parseJsonBody, ApiError } from '@/lib/api';

const inventoryService = new InventoryService(db);
const dataCurrencyService = new DataCurrencyService(db);

type RouteParams = { id: string };

// POST /api/items/[id]/verify - Record a verification event
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const { status, newLocationId, newPropertyId, evidencePhotoUrl, notes } = body;

  if (!status || !['confirmed', 'moved', 'not_found', 'details_wrong'].includes(status as string)) {
    return ApiError.badRequest(
      'Invalid status. Must be: confirmed, moved, not_found, or details_wrong'
    );
  }

  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const updatedItem = await dataCurrencyService.recordVerification({
    itemId: params!.id,
    actorId: userId,
    status: status as 'confirmed' | 'moved' | 'not_found' | 'details_wrong',
    newLocationId: newLocationId as string | undefined,
    newPropertyId: newPropertyId as string | undefined,
    evidencePhotoUrl: evidencePhotoUrl as string | undefined,
    notes: notes as string | undefined,
  });

  return NextResponse.json({
    item: updatedItem,
    message: `Item verification recorded: ${status}`,
  });
});
