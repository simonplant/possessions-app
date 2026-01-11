import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

// GET /api/storage-units/[id] - Get a specific storage unit
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const storageUnitService = factory.getStorageUnitService();
  const storageUnit = await storageUnitService.getStorageUnit(params!.id, userId);

  if (!storageUnit) {
    return ApiError.notFound('Storage unit not found');
  }

  return NextResponse.json({ data: storageUnit });
});

// PUT /api/storage-units/[id] - Update a storage unit
export const PUT = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const storageUnitService = factory.getStorageUnitService();

  try {
    const updated = await storageUnitService.updateStorageUnit(params!.id, userId, {
      name: body.name as string | undefined,
      facilityName: body.facilityName as string | undefined,
      unitNumber: body.unitNumber as string | undefined,
      address: body.address as string | undefined,
      accessCode: body.accessCode as string | undefined,
      notes: body.notes as string | undefined,
      monthlyCost: body.monthlyCost as string | undefined,
      costStartDate: body.costStartDate as string | undefined,
    });

    return NextResponse.json({ data: updated });
  } catch (error) {
    if (error instanceof Error && error.message === 'Storage unit not found') {
      return ApiError.notFound('Storage unit not found');
    }
    throw error;
  }
});

// DELETE /api/storage-units/[id] - Delete a storage unit
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const storageUnitService = factory.getStorageUnitService();

  try {
    await storageUnitService.deleteStorageUnit(params!.id, userId);
    return NextResponse.json({ message: 'Storage unit deleted successfully' });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'Storage unit not found') {
        return ApiError.notFound('Storage unit not found');
      }
      if (error.message.includes('Cannot delete storage unit')) {
        return ApiError.badRequest(error.message);
      }
    }
    throw error;
  }
});
