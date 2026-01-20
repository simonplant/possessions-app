import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { DataCurrencyService } from '@/services/data-currency';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError, validateUUIDParam } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();
const dataCurrencyService = new DataCurrencyService(db);

type RouteParams = { id: string };

// GET /api/areas/[id]/data-quality - Get data quality score for an area (CURRENCY-001)
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  // SEC-015: Validate UUID before database query
  const idResult = validateUUIDParam(params?.id, 'id');
  if (!idResult.success) return idResult.response;

  // Verify area exists and user has access
  const area = await inventoryService.getArea(idResult.id);
  if (!area) {
    return ApiError.notFound('Area');
  }
  if (area.location && area.location.userId !== userId) {
    return ApiError.forbidden();
  }

  const qualityScore = await dataCurrencyService.getAreaDataQualityScore(userId, idResult.id);

  return NextResponse.json({ data: qualityScore });
});
