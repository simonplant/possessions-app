import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

interface ContainerAssignment {
  containerId: string;
  zoneId?: string;
}

interface DepositBatchBody {
  containers: ContainerAssignment[];
  evidencePhotoUrl?: string;
  notes?: string;
}

/**
 * POST /api/storage-units/[id]/deposit-batch
 * Deposit multiple containers into a storage unit
 * G2-001: Deposit workflow - Track what went in and where placed
 */
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const parsed = await parseJsonBody<DepositBatchBody>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate required fields
  if (!body.containers || !Array.isArray(body.containers) || body.containers.length === 0) {
    return ApiError.badRequest('At least one container is required');
  }

  // Validate each container assignment
  for (const assignment of body.containers) {
    if (!assignment.containerId || typeof assignment.containerId !== 'string') {
      return ApiError.badRequest('Each container must have a containerId');
    }
  }

  const storageUnitService = factory.getStorageUnitService();
  const inventoryService = factory.getInventoryService();

  // Verify storage unit ownership
  const storageUnit = await storageUnitService.getStorageUnit(params!.id, userId);
  if (!storageUnit) {
    return ApiError.notFound('Storage unit not found');
  }

  // Verify ownership of all containers
  for (const assignment of body.containers) {
    const container = await inventoryService.getContainer(assignment.containerId);
    if (!container || container.userId !== userId) {
      return ApiError.notFound(`Container ${assignment.containerId} not found`);
    }
  }

  // Verify zones belong to storage unit (if specified)
  const zones = await storageUnitService.getStorageUnitZones(params!.id, userId);
  const zoneIds = new Set(zones.map((z) => z.id));
  for (const assignment of body.containers) {
    if (assignment.zoneId && !zoneIds.has(assignment.zoneId)) {
      return ApiError.badRequest(`Zone ${assignment.zoneId} does not belong to this storage unit`);
    }
  }

  try {
    const result = await storageUnitService.depositContainers({
      storageUnitId: params!.id,
      containers: body.containers,
      actorId: userId,
      evidencePhotoUrl: body.evidencePhotoUrl,
      notes: body.notes,
    });

    return NextResponse.json({ data: result });
  } catch (error) {
    if (error instanceof Error) {
      return ApiError.badRequest(error.message);
    }
    throw error;
  }
});
