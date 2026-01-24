import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryShareService = factory.getInventoryShareService();

type RouteParams = { id: string };

// POST /api/inventory-shares/[id]/revoke - Revoke a share
export const POST = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const revoked = await inventoryShareService.revokeShare(params!.id, userId);

  if (!revoked) {
    return ApiError.notFound('Share not found');
  }

  return NextResponse.json({ success: true, message: 'Share revoked successfully' });
});
