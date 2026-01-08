import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnership, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// POST /api/items/[id]/move - Move an item to a new location
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const { toPropertyId, toLocationId, toContainerId, notes } = body;

  // Validate at least one destination is provided
  if (!toPropertyId && !toLocationId && !toContainerId) {
    return ApiError.badRequest('At least one destination (toPropertyId, toLocationId, or toContainerId) is required');
  }

  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const updatedItem = await inventoryService.moveItem({
    itemId: params!.id,
    toPropertyId: toPropertyId as string | undefined,
    toLocationId: toLocationId as string | undefined,
    toContainerId: toContainerId as string | undefined,
    actorId: userId,
    notes: notes as string | undefined,
  });

  return NextResponse.json({
    item: updatedItem,
    message: 'Item moved successfully',
  });
});
