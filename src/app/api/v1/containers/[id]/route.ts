import { NextRequest } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import {
  withApiKey,
  apiV1Success,
  parseV1JsonBody,
  ApiV1Error,
} from '@/lib/api/v1-middleware';

/**
 * API v1: Container by ID
 * INT-001: REST API - External access to inventory
 *
 * GET /api/v1/containers/:id - Get container by ID
 * PUT /api/v1/containers/:id - Update container
 * DELETE /api/v1/containers/:id - Delete container
 */

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

// Helper to extract ID from URL
function getIdFromUrl(request: NextRequest): string {
  const parts = request.nextUrl.pathname.split('/');
  return parts[parts.length - 1];
}

// GET /api/v1/containers/:id
export const GET = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    const container = await inventoryService.getContainer(id);

    if (!container || container.userId !== userId) {
      return ApiV1Error.notFound('Container');
    }

    return apiV1Success({
      id: container.id,
      name: container.name,
      type: container.type,
      isSealed: container.isSealed,
      isPacked: container.isPacked,
      buildingId: container.currentBuildingId,
      locationId: container.currentLocationId,
      label: container.label,
      description: container.description,
      createdAt: container.createdAt,
      updatedAt: container.updatedAt,
    });
  },
  { requiredScope: 'read' }
);

// PUT /api/v1/containers/:id
export const PUT = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    // Verify ownership
    const existingContainer = await inventoryService.getContainer(id);
    if (!existingContainer || existingContainer.userId !== userId) {
      return ApiV1Error.notFound('Container');
    }

    const parsed = await parseV1JsonBody<{
      name?: string;
      type?: string;
      buildingId?: string | null;
      locationId?: string | null;
      notes?: string;
    }>(request);

    if (!parsed.success) return parsed.response;

    const body = parsed.data;

    // Validate name if provided
    if (body.name !== undefined && (typeof body.name !== 'string' || body.name.trim() === '')) {
      return ApiV1Error.badRequest('name must be a non-empty string');
    }

    // Verify building ownership if provided
    if (body.buildingId) {
      const buildings = await inventoryService.getUserBuildings(userId);
      if (!buildings.some((b) => b.id === body.buildingId)) {
        return ApiV1Error.badRequest('Invalid buildingId - building not found or not owned');
      }
    }

    try {
      const container = await inventoryService.updateContainer(id, {
        name: body.name?.trim(),
        type: body.type,
        currentBuildingId: body.buildingId,
        currentLocationId: body.locationId,
        description: body.notes,
      });

      return apiV1Success({
        id: container.id,
        name: container.name,
        type: container.type,
        isSealed: container.isSealed,
        isPacked: container.isPacked,
        buildingId: container.currentBuildingId,
        locationId: container.currentLocationId,
        label: container.label,
        description: container.description,
        createdAt: container.createdAt,
        updatedAt: container.updatedAt,
      });
    } catch {
      return ApiV1Error.internal('Failed to update container');
    }
  },
  { requiredScope: 'write' }
);

// DELETE /api/v1/containers/:id
export const DELETE = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    // Verify ownership
    const existingContainer = await inventoryService.getContainer(id);
    if (!existingContainer || existingContainer.userId !== userId) {
      return ApiV1Error.notFound('Container');
    }

    try {
      await inventoryService.deleteContainer(id);
      return apiV1Success({ deleted: true });
    } catch {
      return ApiV1Error.internal('Failed to delete container');
    }
  },
  { requiredScope: 'write' }
);
