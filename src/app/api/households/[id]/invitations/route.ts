import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { HouseholdRole } from '@/db/schema/households';

const factory = ServiceFactory.getInstance();
const householdService = factory.getHouseholdService();

type RouteParams = { id: string };

/**
 * GET /api/households/[id]/invitations - Get pending invitations
 */
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const { id: householdId } = params!;

  // Check if user has admin permission (only admins can see invitations)
  const hasPermission = await householdService.hasPermission(householdId, userId, HouseholdRole.ADMIN);
  if (!hasPermission) {
    return ApiError.forbidden('Only admins can view invitations');
  }

  const result = await householdService.getHouseholdInvitations(householdId);

  if (!result.success) {
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ data: result.data });
});

/**
 * POST /api/households/[id]/invitations - Create a new invitation
 */
export const POST = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const { id: householdId } = params!;

  // Check if user has admin permission
  const hasPermission = await householdService.hasPermission(householdId, userId, HouseholdRole.ADMIN);
  if (!hasPermission) {
    return ApiError.forbidden('Only admins can invite members');
  }

  const parsed = await parseJsonBody<{ email: string; role: HouseholdRole }>(request);
  if (!parsed.success) return parsed.response;

  const { email, role } = parsed.data;

  if (!email) {
    return ApiError.badRequest('email is required');
  }

  if (!role) {
    return ApiError.badRequest('role is required');
  }

  const result = await householdService.createInvitation({
    householdId,
    email,
    role,
    invitedBy: userId,
  });

  if (!result.success) {
    if (result.validationErrors) {
      return NextResponse.json(
        { error: 'Validation failed', details: result.validationErrors },
        { status: 400 }
      );
    }
    if (result.error === 'User is already a member of this household') {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }
    if (result.error === 'An invitation is already pending for this email') {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ data: result.data }, { status: 201 });
});

/**
 * DELETE /api/households/[id]/invitations - Cancel an invitation
 */
export const DELETE = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const { id: householdId } = params!;

  // Check if user has admin permission
  const hasPermission = await householdService.hasPermission(householdId, userId, HouseholdRole.ADMIN);
  if (!hasPermission) {
    return ApiError.forbidden('Only admins can cancel invitations');
  }

  const url = new URL(request.url);
  const invitationId = url.searchParams.get('invitationId');

  if (!invitationId) {
    return ApiError.badRequest('invitationId query parameter is required');
  }

  const result = await householdService.cancelInvitation(invitationId);

  if (!result.success) {
    if (result.error === 'Invitation not found') {
      return ApiError.notFound('Invitation');
    }
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ success: true });
});
