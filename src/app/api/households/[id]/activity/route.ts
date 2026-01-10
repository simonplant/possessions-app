import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const householdService = factory.getHouseholdService();

type RouteParams = { id: string };

/**
 * GET /api/households/[id]/activity - Get household activity feed
 */
export const GET = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const { id: householdId } = params!;

  // Check if user is a member
  const hasAccess = await householdService.canAccessHousehold(householdId, userId);
  if (!hasAccess) {
    return ApiError.notFound('Household');
  }

  // Parse pagination params
  const url = new URL(request.url);
  const limit = parseInt(url.searchParams.get('limit') || '50', 10);
  const offset = parseInt(url.searchParams.get('offset') || '0', 10);

  const result = await householdService.getHouseholdActivity(householdId, {
    limit: Math.min(limit, 100), // Cap at 100
    offset,
  });

  if (!result.success) {
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ data: result.data });
});
