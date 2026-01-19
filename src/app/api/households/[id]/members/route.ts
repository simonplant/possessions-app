import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { HouseholdRole } from '@/db/schema/households';

const factory = ServiceFactory.getInstance();
const householdService = factory.getHouseholdService();

type RouteParams = { id: string };

/**
 * PUT /api/households/[id]/members - Update member role
 */
export const PUT = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const { id: householdId } = params!;

  // Check if user has admin permission
  const hasPermission = await householdService.hasPermission(householdId, userId, HouseholdRole.ADMIN);
  if (!hasPermission) {
    return ApiError.forbidden('Only admins can update member roles');
  }

  const parsed = await parseJsonBody<{ memberId: string; role: HouseholdRole }>(request);
  if (!parsed.success) return parsed.response;

  const { memberId, role } = parsed.data;

  if (!memberId) {
    return ApiError.badRequest('memberId is required');
  }

  if (!role) {
    return ApiError.badRequest('role is required');
  }

  // Prevent demoting yourself if you're the owner
  const householdResult = await householdService.getHousehold(householdId);
  if (householdResult.success && householdResult.data?.ownerId === memberId && role !== HouseholdRole.ADMIN) {
    return ApiError.badRequest('Cannot demote the household owner');
  }

  const result = await householdService.updateMemberRole({
    householdId,
    memberId,
    newRole: role,
    actorId: userId,
  });

  if (!result.success) {
    if (result.validationErrors) {
      return NextResponse.json(
        { error: 'Validation failed', details: result.validationErrors },
        { status: 400 }
      );
    }
    if (result.error === 'Member not found') {
      return ApiError.notFound('Member');
    }
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ data: result.data });
});

/**
 * DELETE /api/households/[id]/members - Remove a member
 */
export const DELETE = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const { id: householdId } = params!;

  // Get memberId from query or body
  const url = new URL(request.url);
  const memberId = url.searchParams.get('memberId');

  if (!memberId) {
    return ApiError.badRequest('memberId query parameter is required');
  }

  // Self-removal (leaving) is always allowed
  if (memberId === userId) {
    const result = await householdService.leaveHousehold(householdId, userId);

    if (!result.success) {
      if (result.error.includes('Owner cannot leave')) {
        return ApiError.badRequest(result.error);
      }
      return ApiError.internal(result.error);
    }

    return NextResponse.json({ success: true });
  }

  // Removing others requires admin permission
  const hasPermission = await householdService.hasPermission(householdId, userId, HouseholdRole.ADMIN);
  if (!hasPermission) {
    return ApiError.forbidden('Only admins can remove members');
  }

  const result = await householdService.deleteMember({
    householdId,
    memberId,
    actorId: userId,
  });

  if (!result.success) {
    if (result.error === 'Member not found') {
      return ApiError.notFound('Member');
    }
    if (result.error === 'Cannot remove the household owner') {
      return ApiError.badRequest(result.error);
    }
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ success: true });
});
