import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnership, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

/**
 * POST /api/items/[id]/pack
 *
 * Pack an item into a container.
 * This endpoint:
 * 1. Moves the item to the specified container
 * 2. Changes the item state to PACKED
 * 3. Records both events in item history
 */
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<{ containerId: string }>(request);
  if (!parsed.success) return parsed.response;

  const { containerId } = parsed.data;

  if (!containerId) {
    return ApiError.badRequest('containerId is required');
  }

  // Get the item and verify ownership
  const item = await inventoryService.getItem(params!.id);
  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  // Verify container exists and belongs to user
  const container = await inventoryService.getContainer(containerId);
  if (!container || container.userId !== userId) {
    return ApiError.forbidden('Cannot pack item into a container you do not own');
  }

  // Check if container is sealed
  if (container.isSealed) {
    return ApiError.badRequest('Cannot pack items into a sealed container. Unseal it first.');
  }

  // Check if item can be packed (valid state transitions)
  const packableStates = ['ACTIVE', 'STORED', 'DRAFT'];
  if (!packableStates.includes(item!.state || '')) {
    return ApiError.badRequest(
      `Cannot pack item in state: ${item!.state}. Item must be ACTIVE, STORED, or DRAFT.`
    );
  }

  // Move item to container (this records history)
  await inventoryService.moveItem({
    itemId: params!.id,
    toContainerId: containerId,
    toLocationId: container.currentLocationId || undefined,
    toAreaId: container.currentAreaId || undefined,
    actorId: userId,
    notes: `Packed into ${container.name}`,
  });

  // Change item state to PACKED (this records history)
  const updatedItem = await inventoryService.changeItemState({
    itemId: params!.id,
    newState: 'PACKED',
    actorId: userId,
    notes: `Packed into container: ${container.name}`,
  });

  // Update container isPacked flag if not already set
  if (!container.isPacked) {
    await inventoryService.updateContainer(containerId, { isPacked: true });
  }

  return NextResponse.json({
    data: {
      item: updatedItem,
      container: {
        id: container.id,
        name: container.name,
      },
    },
    message: 'Item packed successfully',
  });
});
