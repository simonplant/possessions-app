import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { InventoryService } from '@/services/inventory';
import { ConditionService } from '@/services/condition';
import { withAuth, verifyOwnership } from '@/lib/api';

const inventoryService = new InventoryService(db);
const conditionService = new ConditionService(db);

type RouteParams = { id: string };

// GET /api/items/[id]/condition/timeline - Get condition history timeline
export const GET = withAuth<RouteParams>(async (request, { userId }, params) => {
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const { searchParams } = new URL(request.url);
  const limit = parseInt(searchParams.get('limit') || '20', 10);
  const offset = parseInt(searchParams.get('offset') || '0', 10);

  const timeline = await conditionService.getConditionTimeline(params!.id, {
    limit,
    offset,
  });

  return NextResponse.json({
    data: timeline.events,
    meta: {
      total: timeline.total,
      hasMore: timeline.hasMore,
      limit,
      offset,
    },
  });
});
