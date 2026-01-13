import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit, ApiError } from '@/lib/api';
import { ItemEventType } from '@/db/schema/item-history';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// Valid event types for filtering
const VALID_EVENT_TYPES = Object.values(ItemEventType);

// GET /api/items/[id]/history - Get item history timeline with pagination and filtering
export const GET = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnershipExplicit(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  // Parse query parameters
  const url = new URL(request.url);
  const limit = Math.min(parseInt(url.searchParams.get('limit') || '20', 10), 100);
  const offset = parseInt(url.searchParams.get('offset') || '0', 10);
  const eventTypesParam = url.searchParams.get('eventTypes');

  // Validate limit and offset
  if (isNaN(limit) || limit < 1) {
    return ApiError.badRequest('limit must be a positive number');
  }
  if (isNaN(offset) || offset < 0) {
    return ApiError.badRequest('offset must be a non-negative number');
  }

  // Parse and validate event types filter
  let eventTypes: string[] | undefined;
  if (eventTypesParam) {
    eventTypes = eventTypesParam.split(',').map((t) => t.trim());
    const invalidTypes = eventTypes.filter((t) => !VALID_EVENT_TYPES.includes(t as typeof ItemEventType[keyof typeof ItemEventType]));
    if (invalidTypes.length > 0) {
      return ApiError.badRequest(`Invalid event types: ${invalidTypes.join(', ')}. Valid types are: ${VALID_EVENT_TYPES.join(', ')}`);
    }
  }

  const result = await inventoryService.getItemHistoryPaginated(params!.id, {
    limit,
    offset,
    eventTypes,
  });

  return NextResponse.json({
    data: result.events,
    meta: {
      total: result.total,
      limit: result.limit,
      offset: result.offset,
      hasMore: result.hasMore,
    },
  });
});
