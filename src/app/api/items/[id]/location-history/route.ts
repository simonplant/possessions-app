import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();
const historyService = factory.getHistoryService();

type RouteParams = { id: string };

// GET /api/items/[id]/location-history - Get item location journey timeline
export const GET = withAuth<RouteParams>(async (_request: NextRequest, { userId }, params) => {
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnershipExplicit(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const journey = await historyService.getLocationJourney(params!.id);

  return NextResponse.json({
    data: journey,
  });
});
