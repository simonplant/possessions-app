import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const coverageGapService = factory.getCoverageGapService();

type RouteParams = { id: string };

/**
 * GET /api/items/[id]/coverage-gap
 * Get coverage gap details for a specific item with quick actions
 * H3-001: Coverage gap check - Provide quick actions to add missing docs
 */
export const GET = withAuth<RouteParams>(async (request, { userId }, params) => {
  const result = await coverageGapService.getItemGapDetails(params!.id, userId);

  if (!result.item) {
    return ApiError.notFound('Item not found');
  }

  return NextResponse.json({ data: result });
});
