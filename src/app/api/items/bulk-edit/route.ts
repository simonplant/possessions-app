import { NextResponse } from 'next/server';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { ServiceFactory } from '@/lib/service-factory';
import { BulkUpdateChanges } from '@/services/bulk-edit';

const factory = ServiceFactory.getInstance();

// Maximum items allowed per bulk operation (prevents memory exhaustion DoS)
const BULK_OPERATION_LIMIT = 100;

interface BulkEditRequestBody {
  itemIds: string[];
  changes: BulkUpdateChanges;
}

/**
 * POST /api/items/bulk-edit - Bulk edit multiple items
 *
 * Request body:
 * {
 *   itemIds: string[],
 *   changes: {
 *     category?: string,
 *     currentLocationId?: string,
 *     tags?: string[]
 *   }
 * }
 *
 * Response:
 * {
 *   data: {
 *     successCount: number,
 *     failureCount: number,
 *     results: Array<{ itemId: string, success: boolean, error?: string }>,
 *     undoOperationId?: string
 *   }
 * }
 */
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<BulkEditRequestBody>(request);
  if (!parsed.success) return parsed.response;

  const { itemIds, changes } = parsed.data;

  // Validate itemIds
  if (!itemIds || !Array.isArray(itemIds) || itemIds.length === 0) {
    return ApiError.badRequest('itemIds is required and must be a non-empty array');
  }

  // Validate itemIds are strings
  if (!itemIds.every((id) => typeof id === 'string' && id.length > 0)) {
    return ApiError.badRequest('All itemIds must be non-empty strings');
  }

  // Validate limit
  if (itemIds.length > BULK_OPERATION_LIMIT) {
    return ApiError.badRequest(
      `Bulk operations are limited to ${BULK_OPERATION_LIMIT} items per request`
    );
  }

  // Validate changes
  if (!changes || typeof changes !== 'object') {
    return ApiError.badRequest('changes is required and must be an object');
  }

  // Validate at least one change is specified
  const hasCategory = 'category' in changes;
  const hasLocation = 'currentLocationId' in changes;
  const hasTags = 'tags' in changes;

  if (!hasCategory && !hasLocation && !hasTags) {
    return ApiError.badRequest(
      'At least one change must be specified (category, currentLocationId, or tags)'
    );
  }

  // Validate category if provided
  if (hasCategory && typeof changes.category !== 'string') {
    return ApiError.badRequest('category must be a string');
  }

  // Validate currentLocationId if provided
  if (hasLocation && typeof changes.currentLocationId !== 'string') {
    return ApiError.badRequest('currentLocationId must be a string');
  }

  // Validate tags if provided
  if (hasTags) {
    if (!Array.isArray(changes.tags)) {
      return ApiError.badRequest('tags must be an array');
    }
    if (!changes.tags.every((tag) => typeof tag === 'string')) {
      return ApiError.badRequest('All tags must be strings');
    }
  }

  const bulkEditService = factory.getBulkEditService();
  const result = await bulkEditService.bulkUpdate(itemIds, changes, userId, userId);

  return NextResponse.json({ data: result });
});
