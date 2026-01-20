import { NextRequest } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import {
  withApiKey,
  apiV1Success,
  parseV1JsonBody,
  ApiV1Error,
} from '@/lib/api/v1-middleware';

/**
 * API v1: Location by ID (formerly Building)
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

// GET /api/v1/locations/:id
export const GET = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    const location = await inventoryService.getLocation(id);

    if (!location || location.userId !== userId) {
      return ApiV1Error.notFound('Location');
    }

    return apiV1Success({
      id: location.id,
      name: location.name,
      type: location.type,
      address: location.address,
      notes: location.notes,
      monthlyCost: location.monthlyCost,
      costStartDate: location.costStartDate,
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

    // Verify ownership
    const existingLocation = await inventoryService.getLocation(id);
    if (!existingLocation || existingLocation.userId !== userId) {
      return ApiV1Error.notFound('Location');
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
      const location = await inventoryService.updateLocation(id, {
        name: body.name?.trim(),
        type: body.type,
        address: body.address,
        notes: body.notes,
        monthlyCost: body.monthlyCost,
        costStartDate: body.costStartDate,
      });

      return apiV1Success({
        id: location.id,
        name: location.name,
        type: location.type,
        address: location.address,
        notes: location.notes,
        monthlyCost: location.monthlyCost,
        costStartDate: location.costStartDate,
        createdAt: location.createdAt,
        updatedAt: location.updatedAt,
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

    // Verify ownership
    const existingLocation = await inventoryService.getLocation(id);
    if (!existingLocation || existingLocation.userId !== userId) {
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
