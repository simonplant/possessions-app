import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnership, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();
const valuationService = factory.getValuationService();

type RouteParams = { id: string };

// GET /api/items/[id]/valuations - Get valuation history
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const valuations = await valuationService.getValuationHistory(params!.id);
  const depreciation = await valuationService.getDepreciationRate(params!.id);

  return NextResponse.json({
    valuations,
    depreciation,
    currentValue: ownership.resource.currentValue,
  });
});

// POST /api/items/[id]/valuations - Record a new valuation
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  if (!body.value || !body.valuationType) {
    return ApiError.badRequest('Missing required fields: value, valuationType');
  }

  const valuation = await valuationService.recordValuation({
    itemId: params!.id,
    value: parseFloat(body.value as string),
    valuationType: body.valuationType as string,
    source: body.source as string | undefined,
    confidence: body.confidence ? parseFloat(body.confidence as string) : undefined,
    notes: body.notes as string | undefined,
    evidenceUrl: body.evidenceUrl as string | undefined,
    valuedAt: body.valuedAt ? new Date(body.valuedAt as string) : undefined,
  });

  return NextResponse.json({ valuation }, { status: 201 });
});
