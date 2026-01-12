import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnership, parseJsonBody, ApiError } from '@/lib/api';
import { safeParseFloat, safeParseFloatOptional, safeParseDateOptional } from '@/lib/validation';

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

  if (!body.valuationType) {
    return ApiError.badRequest('Missing required field: valuationType');
  }

  // Validate value (required, must be non-negative)
  const valueResult = safeParseFloat(body.value, {
    fieldName: 'value',
    min: 0,
    allowNegative: false,
  });
  if (!valueResult.success) {
    return ApiError.badRequest(valueResult.error);
  }

  // Validate optional confidence (0-100 range)
  const confidenceResult = safeParseFloatOptional(body.confidence, {
    fieldName: 'confidence',
    min: 0,
    max: 100,
  });
  if (confidenceResult && !confidenceResult.success) {
    return ApiError.badRequest(confidenceResult.error);
  }

  // Validate optional date
  const valuedAtResult = safeParseDateOptional(body.valuedAt, {
    fieldName: 'valuedAt',
    allowFuture: false,
  });
  if (valuedAtResult && !valuedAtResult.success) {
    return ApiError.badRequest(valuedAtResult.error);
  }

  const valuation = await valuationService.recordValuation({
    itemId: params!.id,
    value: valueResult.value,
    valuationType: body.valuationType as string,
    source: body.source as string | undefined,
    confidence: confidenceResult?.value,
    notes: body.notes as string | undefined,
    evidenceUrl: body.evidenceUrl as string | undefined,
    valuedAt: valuedAtResult?.value,
  });

  return NextResponse.json({ valuation }, { status: 201 });
});
