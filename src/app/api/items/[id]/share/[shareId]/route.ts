import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const itemShareService = factory.getItemShareService();

type RouteParams = { id: string; shareId: string };

// DELETE /api/items/[id]/share/[shareId] - Revoke a share
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const revoked = await itemShareService.revokeShare(params!.shareId, userId);

  if (!revoked) {
    return ApiError.notFound('Share not found');
  }

  return NextResponse.json({
    success: true,
    message: 'Share revoked successfully',
  });
});
