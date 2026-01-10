import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { HouseholdRole } from '@/db/schema/households';

const factory = ServiceFactory.getInstance();
const householdService = factory.getHouseholdService();

type RouteParams = { id: string };

/**
 * GET /api/households/[id] - Get household details
 */
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const { id } = params!;

  // Check if user is a member
  const hasAccess = await householdService.canAccessHousehold(id, userId);
  if (!hasAccess) {
    return ApiError.notFound('Household');
  }

  const result = await householdService.getHousehold(id);

  if (!result.success) {
    return ApiError.internal(result.error);
  }

  if (!result.data) {
    return ApiError.notFound('Household');
  }

  return NextResponse.json({ data: result.data });
});

/**
 * PUT /api/households/[id] - Update household details
 */
export const PUT = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const { id } = params!;

  // Check if user has admin permission
  const hasPermission = await householdService.hasPermission(id, userId, HouseholdRole.ADMIN);
  if (!hasPermission) {
    return ApiError.forbidden('Only admins can update household details');
  }

  const parsed = await parseJsonBody<{ name?: string }>(request);
  if (!parsed.success) return parsed.response;

  const result = await householdService.updateHousehold(id, parsed.data);

  if (!result.success) {
    if (result.validationErrors) {
      return NextResponse.json(
        { error: 'Validation failed', details: result.validationErrors },
        { status: 400 }
      );
    }
    if (result.error === 'Household not found') {
      return ApiError.notFound('Household');
    }
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ data: result.data });
});

/**
 * DELETE /api/households/[id] - Delete household
 */
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const { id } = params!;

  // Get household to check ownership
  const householdResult = await householdService.getHousehold(id);
  if (!householdResult.success || !householdResult.data) {
    return ApiError.notFound('Household');
  }

  // Only owner can delete
  if (householdResult.data.ownerId !== userId) {
    return ApiError.forbidden('Only the owner can delete the household');
  }

  const result = await householdService.deleteHousehold(id);

  if (!result.success) {
    if (result.error === 'Household not found') {
      return ApiError.notFound('Household');
    }
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ success: true });
});
