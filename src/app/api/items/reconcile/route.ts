import { NextResponse } from 'next/server';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';

const factory = ServiceFactory.getInstance();

// Maximum items allowed per bulk operation (prevents memory exhaustion DoS)
const BULK_OPERATION_LIMIT = 1000;

/**
 * GET /api/items/reconcile
 * Get items with unknown/null area for reconciliation
 * Query params:
 * - limit: number (default 50)
 * - offset: number (default 0)
 */
export const GET = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const limit = parseInt(searchParams.get('limit') ?? '50', 10);
  const offset = parseInt(searchParams.get('offset') ?? '0', 10);

  // Validate parameters
  if (isNaN(limit) || limit < 1 || limit > 100) {
    return ApiError.badRequest('limit must be a number between 1 and 100');
  }
  if (isNaN(offset) || offset < 0) {
    return ApiError.badRequest('offset must be a non-negative number');
  }

  const reconciliationService = factory.getReconciliationService();

  const [items, totalCount] = await Promise.all([
    reconciliationService.getItemsWithUnknownArea(userId, { limit, offset }),
    reconciliationService.getUnknownAreaCount(userId),
  ]);

  return NextResponse.json({
    data: items,
    meta: {
      total: totalCount,
      limit,
      offset,
      hasMore: offset + items.length < totalCount,
    },
  });
});

/**
 * POST /api/items/reconcile
 * Assign area to item(s) during reconciliation
 * Body:
 * - itemIds: string[] - array of item IDs to reconcile
 * - locationId: string - target location ID
 * - areaId: string - target area ID
 * - notes?: string - optional notes
 */
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<{
    itemIds: string[];
    locationId: string;
    areaId: string;
    notes?: string;
  }>(request);

  if (!parsed.success) return parsed.response;

  const { itemIds, locationId, areaId, notes } = parsed.data;

  // Validate required fields
  if (!itemIds || !Array.isArray(itemIds) || itemIds.length === 0) {
    return ApiError.badRequest('itemIds must be a non-empty array of item IDs');
  }

  if (itemIds.length > BULK_OPERATION_LIMIT) {
    return ApiError.badRequest(
      `Bulk operations are limited to ${BULK_OPERATION_LIMIT} items per request`
    );
  }
  if (!locationId || typeof locationId !== 'string') {
    return ApiError.badRequest('locationId is required');
  }
  if (!areaId || typeof areaId !== 'string') {
    return ApiError.badRequest('areaId is required');
  }

  const reconciliationService = factory.getReconciliationService();

  // Single item vs bulk
  if (itemIds.length === 1) {
    const result = await reconciliationService.assignArea({
      itemId: itemIds[0],
      userId,
      locationId,
      areaId,
      actorId: userId,
      notes,
    });

    if (!result.success) {
      return ApiError.badRequest(result.error ?? 'Failed to assign area');
    }

    return NextResponse.json({
      data: result,
      message: 'Area assigned successfully',
    });
  }

  // Bulk assignment
  const result = await reconciliationService.bulkAssignArea({
    itemIds,
    userId,
    locationId,
    areaId,
    actorId: userId,
    notes,
  });

  if (result.failed > 0 && result.success === 0) {
    return ApiError.badRequest(result.results[0]?.error ?? 'Failed to assign areas');
  }

  return NextResponse.json({
    data: {
      success: result.success,
      failed: result.failed,
      results: result.results,
    },
    message: `Assigned area to ${result.success} item(s)`,
  });
});
