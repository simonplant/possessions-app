import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { items, ItemState } from '@/db/schema';
import { eq, and, inArray } from 'drizzle-orm';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

// Maximum items allowed per bulk operation (prevents memory exhaustion DoS)
const BULK_OPERATION_LIMIT = 1000;

// Valid bulk actions - validated before processing to prevent input echoing in errors
const VALID_BULK_ACTIONS = ['delete', 'updateState', 'moveToArea', 'assignCategory'] as const;
type BulkAction = (typeof VALID_BULK_ACTIONS)[number];

// POST /api/items/bulk - Bulk operations on items
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const { action, itemIds, data } = parsed.data;

  if (!action || !itemIds || !Array.isArray(itemIds) || itemIds.length === 0) {
    return ApiError.badRequest('Action and itemIds are required');
  }

  // Validate action against allowed values before processing (SEC-009: prevents input echoing)
  if (!VALID_BULK_ACTIONS.includes(action as BulkAction)) {
    return ApiError.badRequest('Invalid action. Use: delete, updateState, moveToArea, or assignCategory');
  }

  if (itemIds.length > BULK_OPERATION_LIMIT) {
    return ApiError.badRequest(
      `Bulk operations are limited to ${BULK_OPERATION_LIMIT} items per request`
    );
  }

  // Verify all items belong to the user
  const userItems = await db.query.items.findMany({
    where: and(eq(items.userId, userId), inArray(items.id, itemIds as string[])),
  });

  if (userItems.length !== itemIds.length) {
    return ApiError.forbidden();
  }

  let result;

  switch (action) {
    case 'delete':
      await db
        .delete(items)
        .where(and(eq(items.userId, userId), inArray(items.id, itemIds as string[])));
      result = { deleted: itemIds.length };
      break;

    case 'updateState':
      if (!(data as Record<string, unknown>)?.state) {
        return ApiError.badRequest('State is required for updateState action');
      }
      await db
        .update(items)
        .set({ state: (data as Record<string, unknown>).state as ItemState, updatedAt: new Date() })
        .where(and(eq(items.userId, userId), inArray(items.id, itemIds as string[])));
      result = { updated: itemIds.length };
      break;

    case 'moveToArea': {
      const areaData = data as Record<string, unknown>;
      if (!areaData?.locationType) {
        return ApiError.badRequest('Location type is required for moveToArea action');
      }

      const updateData: Record<string, unknown> = { updatedAt: new Date() };

      if (areaData.locationType === 'area') {
        if (!areaData.areaId) {
          return ApiError.badRequest('areaId is required for area');
        }
        // Validate target area belongs to user (security: prevent cross-user access)
        const targetArea = await inventoryService.getArea(
          areaData.areaId as string
        );
        if (!targetArea || targetArea.location?.userId !== userId) {
          return ApiError.forbidden('Cannot move items to an area you do not own');
        }
        updateData.currentAreaId = areaData.areaId;
        updateData.currentContainerId = null;
        updateData.customLocation = null;
      } else if (areaData.locationType === 'container') {
        if (!areaData.containerId) {
          return ApiError.badRequest('containerId is required for container');
        }
        // Validate target container belongs to user (security: prevent cross-user access)
        const targetContainer = await inventoryService.getContainer(
          areaData.containerId as string
        );
        if (!targetContainer || targetContainer.userId !== userId) {
          return ApiError.forbidden('Cannot move items to a container you do not own');
        }
        updateData.currentContainerId = areaData.containerId;
        updateData.currentAreaId = null;
        updateData.customLocation = null;
      } else if (areaData.locationType === 'custom') {
        if (!areaData.customLocation) {
          return ApiError.badRequest('customLocation is required for custom location');
        }
        updateData.customLocation = areaData.customLocation;
        updateData.currentAreaId = null;
        updateData.currentContainerId = null;
      }

      await db
        .update(items)
        .set(updateData)
        .where(and(eq(items.userId, userId), inArray(items.id, itemIds as string[])));
      result = { updated: itemIds.length };
      break;
    }

    case 'assignCategory': {
      const categoryData = data as Record<string, unknown>;
      if (!categoryData?.category || typeof categoryData.category !== 'string') {
        return ApiError.badRequest('category is required for assignCategory action');
      }

      const categorizationService = factory.getCategorizationService();
      const bulkResult = await categorizationService.bulkAssignCategory({
        itemIds: itemIds as string[],
        userId,
        category: categoryData.category as string,
        subCategory: categoryData.subCategory as string | undefined,
        actorId: userId,
        notes: categoryData.notes as string | undefined,
      });
      result = { updated: bulkResult.updated };
      break;
    }

    default:
      // This should never be reached due to validation above, but TypeScript needs it
      return ApiError.badRequest('Invalid action');
  }

  return NextResponse.json(result);
});
