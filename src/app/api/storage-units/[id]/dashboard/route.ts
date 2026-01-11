import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

// GET /api/storage-units/[id]/dashboard - Get storage unit dashboard data
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const storageUnitService = factory.getStorageUnitService();

  try {
    const dashboard = await storageUnitService.getStorageUnitDashboard(params!.id, userId);
    return NextResponse.json({ data: dashboard });
  } catch (error) {
    if (error instanceof Error && error.message === 'Storage unit not found') {
      return ApiError.notFound('Storage unit not found');
    }
    throw error;
  }
});
