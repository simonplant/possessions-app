import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const householdService = factory.getHouseholdService();

/**
 * GET /api/invitations/accept - Get user's pending invitations
 */
export const GET = withAuth(async (_request, { session }) => {
  const email = session.user?.email;

  if (!email) {
    return ApiError.badRequest('User email not found');
  }

  const result = await householdService.getUserPendingInvitations(email);

  if (!result.success) {
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ data: result.data });
});

/**
 * POST /api/invitations/accept - Accept an invitation
 */
export const POST = withAuth(async (request: NextRequest, { userId }) => {
  const parsed = await parseJsonBody<{ token: string }>(request);
  if (!parsed.success) return parsed.response;

  const { token } = parsed.data;

  if (!token) {
    return ApiError.badRequest('token is required');
  }

  const result = await householdService.acceptInvitation(token, userId);

  if (!result.success) {
    if (result.error === 'Invitation not found') {
      return ApiError.notFound('Invitation');
    }
    if (result.error.includes('already been')) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }
    if (result.error === 'Invitation has expired') {
      return NextResponse.json({ error: result.error }, { status: 410 });
    }
    if (result.error === 'This invitation is for a different email address') {
      return ApiError.forbidden(result.error);
    }
    if (result.error === 'You are already a member of this household') {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ data: result.data }, { status: 201 });
});

/**
 * DELETE /api/invitations/accept - Decline an invitation
 */
export const DELETE = withAuth(async (request: NextRequest, { userId }) => {
  const url = new URL(request.url);
  const token = url.searchParams.get('token');

  if (!token) {
    return ApiError.badRequest('token query parameter is required');
  }

  const result = await householdService.declineInvitation(token, userId);

  if (!result.success) {
    if (result.error === 'Invitation not found') {
      return ApiError.notFound('Invitation');
    }
    if (result.error.includes('already been')) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }
    if (result.error === 'This invitation is for a different email address') {
      return ApiError.forbidden(result.error);
    }
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ success: true });
});
