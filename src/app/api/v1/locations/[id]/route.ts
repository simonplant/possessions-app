import { NextRequest } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import {
  withApiKey,
  apiV1Success,
  parseV1JsonBody,
  ApiV1Error,
} from '@/lib/api/v1-middleware';

/**
 * API v1: Location by ID
 * INT-001: REST API - External access to inventory
 *
 * GET /api/v1/locations/:id - Get location by ID
 * PUT /api/v1/locations/:id - Update location
 * DELETE /api/v1/locations/:id - Delete location
 */

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

// Helper to extract ID from URL
function getIdFromUrl(request: NextRequest): string {
  const parts = request.nextUrl.pathname.split('/');
  return parts[parts.length - 1];
}

// Helper to verify location ownership via building
async function verifyLocationOwnership(
  locationId: string,
  userId: string
): Promise<{ owned: boolean; location?: Awaited<ReturnType<typeof inventoryService.getLocation>> }> {
  const location = await inventoryService.getLocation(locationId);
  if (!location) {
    return { owned: false };
  }

  const building = await inventoryService.getBuilding(location.buildingId);
  if (!building || building.userId !== userId) {
    return { owned: false };
  }

  return { owned: true, location };
}

// GET /api/v1/locations/:id
export const GET = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    const { owned, location } = await verifyLocationOwnership(id, userId);
    if (!owned || !location) {
      return ApiV1Error.notFound('Location');
    }

    return apiV1Success({
      id: location.id,
      name: location.name,
      type: location.type,
      buildingId: location.buildingId,
      floor: location.floor,
      description: location.description,
      createdAt: location.createdAt,
      updatedAt: location.updatedAt,
    });
  },
  { requiredScope: 'read' }
);

// PUT /api/v1/locations/:id
export const PUT = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    const { owned, location } = await verifyLocationOwnership(id, userId);
    if (!owned || !location) {
      return ApiV1Error.notFound('Location');
    }

    const parsed = await parseV1JsonBody<{
      name?: string;
      type?: string;
      floor?: string;
      description?: string;
    }>(request);

    if (!parsed.success) return parsed.response;

    const body = parsed.data;

    // Validate name if provided
    if (body.name !== undefined && (typeof body.name !== 'string' || body.name.trim() === '')) {
      return ApiV1Error.badRequest('name must be a non-empty string');
    }

    try {
      const updatedLocation = await inventoryService.updateLocation(id, {
        name: body.name?.trim(),
        type: body.type,
        floor: body.floor,
        description: body.description,
      });

      return apiV1Success({
        id: updatedLocation.id,
        name: updatedLocation.name,
        type: updatedLocation.type,
        buildingId: updatedLocation.buildingId,
        floor: updatedLocation.floor,
        description: updatedLocation.description,
        createdAt: updatedLocation.createdAt,
        updatedAt: updatedLocation.updatedAt,
      });
    } catch {
      return ApiV1Error.internal('Failed to update location');
    }
  },
  { requiredScope: 'write' }
);

// DELETE /api/v1/locations/:id
export const DELETE = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    const { owned } = await verifyLocationOwnership(id, userId);
    if (!owned) {
      return ApiV1Error.notFound('Location');
    }

    try {
      await inventoryService.deleteLocation(id);
      return apiV1Success({ deleted: true });
    } catch {
      return ApiV1Error.internal('Failed to delete location');
    }
  },
  { requiredScope: 'write' }
);
