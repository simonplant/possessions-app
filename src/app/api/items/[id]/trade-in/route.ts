import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { TradeInService } from '@/services/trade-in';
import { TradeInCondition } from '@/db/schema/trade-in-offers';
import { withAuth, verifyOwnership, parseJsonBody } from '@/lib/api';
import { InventoryService } from '@/services/inventory';

const tradeInService = new TradeInService(db);
const inventoryService = new InventoryService(db);

type RouteParams = { id: string };

// GET /api/items/[id]/trade-in - Get trade-in eligibility and existing offers for an item
export const GET = withAuth<RouteParams>(async (request, { userId }, params) => {
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  // Check eligibility
  const eligibility = await tradeInService.isItemEligible(params!.id, userId);

  // Get existing offers if any
  const comparison = await tradeInService.getOfferComparison(params!.id, userId);

  return NextResponse.json({
    data: {
      item,
      eligibility,
      offers: comparison?.offers || [],
      bestOffer: comparison?.bestOffer || null,
      deviceInfo: comparison?.deviceInfo || null,
    },
  });
});

// POST /api/items/[id]/trade-in - Fetch new trade-in quotes for an item
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  const body = parsed.success ? parsed.data : {};

  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  // Check eligibility first
  const eligibility = await tradeInService.isItemEligible(params!.id, userId);
  if (!eligibility.eligible) {
    return NextResponse.json(
      { error: eligibility.reason || 'Item not eligible for trade-in' },
      { status: 400 }
    );
  }

  // Fetch quotes from all providers
  const comparison = await tradeInService.fetchQuotes({
    itemId: params!.id,
    userId,
    deviceType: body.deviceType as string | undefined,
    deviceModel: body.deviceModel as string | undefined,
    condition: body.condition as TradeInCondition | undefined,
    storageCapacity: body.storageCapacity as string | undefined,
  });

  return NextResponse.json({
    data: comparison,
    message: `Fetched ${comparison.offers.length} trade-in offers`,
  });
});
