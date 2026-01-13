import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db/client';
import { RecentItemsService } from '@/services/recent-items';
import { withAuth, ApiError } from '@/lib/api';

const recentItemsService = new RecentItemsService(db);

// Maximum items allowed per bulk operation (prevents memory exhaustion DoS)
const BULK_OPERATION_LIMIT = 1000;

/**
 * GET /api/items/recent
 * Get recently accessed items for the authenticated user
 *
 * Query params:
 * - limit: number (1-50, default 10)
 * - includeViewed: boolean (default true)
 * - includeAdded: boolean (default true)
 */
export const GET = withAuth(async (request: NextRequest, { userId }) => {
  const searchParams = request.nextUrl.searchParams;

  // Parse and validate limit
  const limitParam = searchParams.get('limit');
  let limit = 10;
  if (limitParam) {
    const parsedLimit = parseInt(limitParam, 10);
    if (isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > 50) {
      return ApiError.badRequest('limit must be between 1 and 50');
    }
    limit = parsedLimit;
  }

  // Parse boolean flags
  const includeViewed = searchParams.get('includeViewed') !== 'false';
  const includeAdded = searchParams.get('includeAdded') !== 'false';

  const items = await recentItemsService.getRecentItems(userId, {
    limit,
    includeViewed,
    includeAdded,
  });

  return NextResponse.json({ data: items, count: items.length });
});

/**
 * DELETE /api/items/recent
 * Clear recent access history for the authenticated user
 *
 * Request body (optional):
 * - itemIds: string[] - specific items to clear (if not provided, clears all)
 */
export const DELETE = withAuth(async (request: NextRequest, { userId }) => {
  let itemIds: string[] | undefined;

  // Check if body contains specific item IDs
  try {
    const body = await request.json();
    if (body.itemIds && Array.isArray(body.itemIds)) {
      itemIds = body.itemIds.filter((id: unknown) => typeof id === 'string');
    }
  } catch {
    // No body or invalid JSON - clear all
  }

  let clearedCount: number;
  if (itemIds && itemIds.length > 0) {
    if (itemIds.length > BULK_OPERATION_LIMIT) {
      return ApiError.badRequest(
        `Bulk operations are limited to ${BULK_OPERATION_LIMIT} items per request`
      );
    }
    clearedCount = await recentItemsService.clearRecentHistoryForItems(itemIds);
  } else {
    clearedCount = await recentItemsService.clearRecentHistory(userId);
  }

  return NextResponse.json({
    success: true,
    message: `Cleared recent history for ${clearedCount} items`,
    clearedCount,
  });
});
