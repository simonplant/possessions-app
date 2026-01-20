import { NextRequest } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import {
  withApiKey,
  apiV1Success,
  parseV1JsonBody,
  ApiV1Error,
} from '@/lib/api/v1-middleware';

/**
 * API v1: Area by ID (formerly Location)
 * INT-001: REST API - External access to inventory
 *
 * GET /api/v1/areas/:id - Get area by ID
 * PUT /api/v1/areas/:id - Update area
 * DELETE /api/v1/areas/:id - Delete area
 */

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

// Helper to extract ID from URL
function getIdFromUrl(request: NextRequest): string {
  const parts = request.nextUrl.pathname.split('/');
  return parts[parts.length - 1];
}

// Helper to verify area ownership via location
async function verifyAreaOwnership(
  areaId: string,
  userId: string
): Promise<{ owned: boolean; area?: Awaited<ReturnType<typeof inventoryService.getArea>> }> {
  const area = await inventoryService.getArea(areaId);
  if (!area) {
    return { owned: false };
  }

  const location = await inventoryService.getLocation(area.locationId);
  if (!location || location.userId !== userId) {
    return { owned: false };
  }

  return { owned: true, area };
}

// GET /api/v1/areas/:id
export const GET = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    const { owned, area } = await verifyAreaOwnership(id, userId);
    if (!owned || !area) {
      return ApiV1Error.notFound('Area');
    }

    return apiV1Success({
      id: area.id,
      name: area.name,
      type: area.type,
      locationId: area.locationId,
      floor: area.floor,
      description: area.description,
      createdAt: area.createdAt,
      updatedAt: area.updatedAt,
    });
  },
  { requiredScope: 'read' }
);

// PUT /api/v1/areas/:id
export const PUT = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    const { owned, area } = await verifyAreaOwnership(id, userId);
    if (!owned || !area) {
      return ApiV1Error.notFound('Area');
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
      const updatedArea = await inventoryService.updateArea(id, {
        name: body.name?.trim(),
        type: body.type,
        floor: body.floor,
        description: body.description,
      });

      return apiV1Success({
        id: updatedArea.id,
        name: updatedArea.name,
        type: updatedArea.type,
        locationId: updatedArea.locationId,
        floor: updatedArea.floor,
        description: updatedArea.description,
        createdAt: updatedArea.createdAt,
        updatedAt: updatedArea.updatedAt,
      });
    } catch {
      return ApiV1Error.internal('Failed to update area');
    }
  },
  { requiredScope: 'write' }
);

// DELETE /api/v1/areas/:id
export const DELETE = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    const { owned } = await verifyAreaOwnership(id, userId);
    if (!owned) {
      return ApiV1Error.notFound('Area');
    }

    try {
      await inventoryService.deleteArea(id);
      return apiV1Success({ deleted: true });
    } catch {
      return ApiV1Error.internal('Failed to delete area');
    }
  },
  { requiredScope: 'write' }
);
