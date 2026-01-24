import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const inventoryShareService = factory.getInventoryShareService();

type RouteParams = { id: string };

// GET /api/inventory-shares/[id]/access-log - Get access log for a share
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  try {
    const accessLog = await inventoryShareService.getShareAccessLog(params!.id, userId);

    return NextResponse.json({ data: accessLog });
  } catch (error) {
    if (error instanceof Error && error.message === 'Share not found') {
      return ApiError.notFound('Share not found');
    }
    throw error;
  }
});
