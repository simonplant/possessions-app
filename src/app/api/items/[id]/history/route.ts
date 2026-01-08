import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// GET /api/items/[id]/history - Get item history timeline
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnershipExplicit(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const history = await inventoryService.getItemHistory(params!.id);
  return NextResponse.json({ data: history });
});
