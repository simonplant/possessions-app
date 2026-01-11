import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

// POST /api/storage-units/[id]/retrieve - Retrieve an item from storage
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate required fields
  if (!body.itemId || typeof body.itemId !== 'string') {
    return ApiError.badRequest('Item ID is required');
  }
  if (!body.toBuildingId || typeof body.toBuildingId !== 'string') {
    return ApiError.badRequest('Destination building ID is required');
  }

  // Verify item ownership and that it's in this storage unit
  const inventoryService = factory.getInventoryService();
  const item = await inventoryService.getItem(body.itemId);
  if (!item || item.userId !== userId) {
    return ApiError.notFound('Item not found');
  }
  if (item.currentBuildingId !== params!.id) {
    return ApiError.badRequest('Item is not in this storage unit');
  }

  const storageUnitService = factory.getStorageUnitService();

  // Verify storage unit ownership
  const storageUnit = await storageUnitService.getStorageUnit(params!.id, userId);
  if (!storageUnit) {
    return ApiError.notFound('Storage unit not found');
  }

  // Verify destination building ownership
  const destBuilding = await inventoryService.getBuilding(body.toBuildingId);
  if (!destBuilding || destBuilding.userId !== userId) {
    return ApiError.notFound('Destination building not found');
  }

  try {
    const updatedItem = await storageUnitService.retrieveItem({
      itemId: body.itemId,
      toBuildingId: body.toBuildingId,
      toLocationId: body.toLocationId as string | undefined,
      actorId: userId,
      evidencePhotoUrl: body.evidencePhotoUrl as string | undefined,
      notes: body.notes as string | undefined,
    });

    return NextResponse.json({ data: updatedItem });
  } catch (error) {
    if (error instanceof Error) {
      return ApiError.badRequest(error.message);
    }
    throw error;
  }
});
