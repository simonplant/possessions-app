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
  const { toLocationId, toAreaId, toContainerId, notes } = body;

  // Validate at least one destination is provided
  if (!toLocationId && !toAreaId && !toContainerId) {
    return ApiError.badRequest(
      'At least one destination (toLocationId, toAreaId, or toContainerId) is required'
    );
  }

  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  // Validate target location belongs to user (security: prevent cross-user access)
  if (toLocationId) {
    const targetLocation = await inventoryService.getLocation(toLocationId as string);
    if (!targetLocation || targetLocation.userId !== userId) {
      return ApiError.forbidden('Cannot move item to a location you do not own');
    }
  }

  // Validate target area belongs to user
  if (toAreaId) {
    const targetArea = await inventoryService.getArea(toAreaId as string);
    if (!targetArea || targetArea.location?.userId !== userId) {
      return ApiError.forbidden('Cannot move item to an area you do not own');
    }
  }

  // Validate target container belongs to user
  if (toContainerId) {
    const targetContainer = await inventoryService.getContainer(toContainerId as string);
    if (!targetContainer || targetContainer.userId !== userId) {
      return ApiError.forbidden('Cannot move item to a container you do not own');
    }
  }

  const updatedItem = await inventoryService.moveItem({
    itemId: params!.id,
    toLocationId: toLocationId as string | undefined,
    toAreaId: toAreaId as string | undefined,
    toContainerId: toContainerId as string | undefined,
    actorId: userId,
    notes: notes as string | undefined,
  });

  return NextResponse.json({
    item: updatedItem,
    message: 'Item moved successfully',
  });
});
