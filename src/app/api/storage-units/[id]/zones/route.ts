import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

// GET /api/storage-units/[id]/zones - Get all zones in a storage unit
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const storageUnitService = factory.getStorageUnitService();

  try {
    const zones = await storageUnitService.getStorageUnitZones(params!.id, userId);
    return NextResponse.json({ data: zones });
  } catch (error) {
    if (error instanceof Error && error.message === 'Storage unit not found') {
      return ApiError.notFound('Storage unit not found');
    }
    throw error;
  }
});

// POST /api/storage-units/[id]/zones - Create a new zone in a storage unit
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate required fields with field-level errors
  const missingFields: string[] = [];
  if (!body.name || typeof body.name !== 'string' || !body.name.trim()) {
    missingFields.push('name');
  }
  if (missingFields.length > 0) {
    return ApiError.badRequest('Missing required fields', missingFields);
  }

  const name = (body.name as string).trim();
  const storageUnitService = factory.getStorageUnitService();

  // Check for duplicate zone name within this storage unit
  try {
    const existingZones = await storageUnitService.getStorageUnitZones(params!.id, userId);
    const duplicate = existingZones.find(
      (zone) => zone.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      // SEC-009: Don't echo user input in error message
      return ApiError.conflict(
        'A zone with this name already exists in this storage unit',
        duplicate.id
      );
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'Storage unit not found') {
      return ApiError.notFound('Storage unit not found');
    }
    throw error;
  }

  try {
    const zone = await storageUnitService.createZone({
      storageUnitId: params!.id,
      userId,
      name,
      type: body.type as 'shelf' | 'row' | 'section' | 'zone' | 'other' | undefined,
      description: body.description as string | undefined,
      floor: body.floor as string | undefined,
    });

    return NextResponse.json({ data: zone }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === 'Storage unit not found') {
      return ApiError.notFound('Storage unit not found');
    }
    throw error;
  }
});
