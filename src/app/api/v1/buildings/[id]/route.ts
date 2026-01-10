import { NextRequest } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import {
  withApiKey,
  apiV1Success,
  parseV1JsonBody,
  ApiV1Error,
} from '@/lib/api/v1-middleware';

/**
 * API v1: Building by ID
 * INT-001: REST API - External access to inventory
 *
 * GET /api/v1/buildings/:id - Get building by ID
 * PUT /api/v1/buildings/:id - Update building
 * DELETE /api/v1/buildings/:id - Delete building
 */

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

// Helper to extract ID from URL
function getIdFromUrl(request: NextRequest): string {
  const parts = request.nextUrl.pathname.split('/');
  return parts[parts.length - 1];
}

// GET /api/v1/buildings/:id
export const GET = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    const building = await inventoryService.getBuilding(id);

    if (!building || building.userId !== userId) {
      return ApiV1Error.notFound('Building');
    }

    return apiV1Success({
      id: building.id,
      name: building.name,
      type: building.type,
      address: building.address,
      notes: building.notes,
      monthlyCost: building.monthlyCost,
      costStartDate: building.costStartDate,
      createdAt: building.createdAt,
      updatedAt: building.updatedAt,
    });
  },
  { requiredScope: 'read' }
);

// PUT /api/v1/buildings/:id
export const PUT = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    // Verify ownership
    const existingBuilding = await inventoryService.getBuilding(id);
    if (!existingBuilding || existingBuilding.userId !== userId) {
      return ApiV1Error.notFound('Building');
    }

    const parsed = await parseV1JsonBody<{
      name?: string;
      type?: string;
      address?: string;
      notes?: string;
      monthlyCost?: string;
      costStartDate?: string;
    }>(request);

    if (!parsed.success) return parsed.response;

    const body = parsed.data;

    // Validate name if provided
    if (body.name !== undefined && (typeof body.name !== 'string' || body.name.trim() === '')) {
      return ApiV1Error.badRequest('name must be a non-empty string');
    }

    try {
      const building = await inventoryService.updateBuilding(id, {
        name: body.name?.trim(),
        type: body.type,
        address: body.address,
        notes: body.notes,
        monthlyCost: body.monthlyCost,
        costStartDate: body.costStartDate,
      });

      return apiV1Success({
        id: building.id,
        name: building.name,
        type: building.type,
        address: building.address,
        notes: building.notes,
        monthlyCost: building.monthlyCost,
        costStartDate: building.costStartDate,
        createdAt: building.createdAt,
        updatedAt: building.updatedAt,
      });
    } catch {
      return ApiV1Error.internal('Failed to update building');
    }
  },
  { requiredScope: 'write' }
);

// DELETE /api/v1/buildings/:id
export const DELETE = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    // Verify ownership
    const existingBuilding = await inventoryService.getBuilding(id);
    if (!existingBuilding || existingBuilding.userId !== userId) {
      return ApiV1Error.notFound('Building');
    }

    try {
      await inventoryService.deleteBuilding(id);
      return apiV1Success({ deleted: true });
    } catch {
      return ApiV1Error.internal('Failed to delete building');
    }
  },
  { requiredScope: 'write' }
);
