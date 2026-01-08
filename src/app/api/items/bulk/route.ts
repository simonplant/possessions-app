import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { items, ItemState } from '@/db/schema';
import { eq, and, inArray } from 'drizzle-orm';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

// POST /api/items/bulk - Bulk operations on items
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const { action, itemIds, data } = parsed.data;

  if (!action || !itemIds || !Array.isArray(itemIds) || itemIds.length === 0) {
    return ApiError.badRequest('Action and itemIds are required');
  }

  // Verify all items belong to the user
  const userItems = await db.query.items.findMany({
    where: and(
      eq(items.userId, userId),
      inArray(items.id, itemIds as string[])
    ),
  });

  if (userItems.length !== itemIds.length) {
    return ApiError.forbidden();
  }

  let result;

  switch (action) {
    case 'delete':
      await db.delete(items).where(
        and(
          eq(items.userId, userId),
          inArray(items.id, itemIds as string[])
        )
      );
      result = { deleted: itemIds.length };
      break;

    case 'updateState':
      if (!(data as Record<string, unknown>)?.state) {
        return ApiError.badRequest('State is required for updateState action');
      }
      await db.update(items)
        .set({ state: (data as Record<string, unknown>).state as ItemState, updatedAt: new Date() })
        .where(
          and(
            eq(items.userId, userId),
            inArray(items.id, itemIds as string[])
          )
        );
      result = { updated: itemIds.length };
      break;

    case 'moveToLocation': {
      const locationData = data as Record<string, unknown>;
      if (!locationData?.locationType) {
        return ApiError.badRequest('Location type is required for moveToLocation action');
      }

      const updateData: Record<string, unknown> = { updatedAt: new Date() };

      if (locationData.locationType === 'location') {
        if (!locationData.locationId) {
          return ApiError.badRequest('locationId is required for location');
        }
        updateData.currentLocationId = locationData.locationId;
        updateData.currentContainerId = null;
        updateData.customLocation = null;
      } else if (locationData.locationType === 'container') {
        if (!locationData.containerId) {
          return ApiError.badRequest('containerId is required for container');
        }
        updateData.currentContainerId = locationData.containerId;
        updateData.currentLocationId = null;
        updateData.customLocation = null;
      } else if (locationData.locationType === 'custom') {
        if (!locationData.customLocation) {
          return ApiError.badRequest('customLocation is required for custom location');
        }
        updateData.customLocation = locationData.customLocation;
        updateData.currentLocationId = null;
        updateData.currentContainerId = null;
      }

      await db.update(items)
        .set(updateData)
        .where(
          and(
            eq(items.userId, userId),
            inArray(items.id, itemIds as string[])
          )
        );
      result = { updated: itemIds.length };
      break;
    }

    default:
      return ApiError.badRequest(`Unknown action: ${action}`);
  }

  return NextResponse.json(result);
});
