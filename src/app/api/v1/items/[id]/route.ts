import { NextRequest } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import {
  withApiKey,
  apiV1Success,
  parseV1JsonBody,
  ApiV1Error,
} from '@/lib/api/v1-middleware';

/**
 * API v1: Item by ID
 * INT-001: REST API - External access to inventory
 *
 * GET /api/v1/items/:id - Get item by ID
 * PUT /api/v1/items/:id - Update item
 * DELETE /api/v1/items/:id - Delete item
 */

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

// Helper to extract ID from URL
function getIdFromUrl(request: NextRequest): string {
  const parts = request.nextUrl.pathname.split('/');
  return parts[parts.length - 1];
}

// GET /api/v1/items/:id
export const GET = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    const item = await inventoryService.getItem(id);

    if (!item || item.userId !== userId) {
      return ApiV1Error.notFound('Item');
    }

    return apiV1Success({
      id: item.id,
      name: item.name,
      category: item.category,
      state: item.state,
      value: item.value,
      purchaseDate: item.purchaseDate,
      notes: item.notes,
      locationId: item.currentLocationId,
      areaId: item.currentAreaId,
      containerId: item.currentContainerId,
      images: item.images,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  },
  { requiredScope: 'read' }
);

// PUT /api/v1/items/:id
export const PUT = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    // Verify ownership
    const existingItem = await inventoryService.getItem(id);
    if (!existingItem || existingItem.userId !== userId) {
      return ApiV1Error.notFound('Item');
    }

    const parsed = await parseV1JsonBody<{
      name?: string;
      category?: string;
      state?: string;
      value?: string;
      purchaseDate?: string;
      notes?: string;
      locationId?: string | null;
      areaId?: string | null;
      containerId?: string | null;
      images?: string[];
    }>(request);

    if (!parsed.success) return parsed.response;

    const body = parsed.data;

    // Validate name if provided
    if (body.name !== undefined && (typeof body.name !== 'string' || body.name.trim() === '')) {
      return ApiV1Error.badRequest('name must be a non-empty string');
    }

    // Validate locationId ownership if provided
    if (body.locationId) {
      const locations = await inventoryService.getUserLocations(userId);
      if (!locations.some((l) => l.id === body.locationId)) {
        return ApiV1Error.badRequest('Invalid locationId - location not found or not owned');
      }
    }

    try {
      const item = await inventoryService.updateItem(id, {
        name: body.name?.trim(),
        category: body.category,
        state: body.state as 'ACTIVE' | 'PACKED' | 'STORED' | undefined,
        value: body.value,
        purchaseDate: body.purchaseDate,
        notes: body.notes,
        currentLocationId: body.locationId,
        currentAreaId: body.areaId,
        currentContainerId: body.containerId,
        images: body.images,
      });

      return apiV1Success({
        id: item.id,
        name: item.name,
        category: item.category,
        state: item.state,
        value: item.value,
        purchaseDate: item.purchaseDate,
        notes: item.notes,
        locationId: item.currentLocationId,
        areaId: item.currentAreaId,
        containerId: item.currentContainerId,
        images: item.images,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      });
    } catch {
      return ApiV1Error.internal('Failed to update item');
    }
  },
  { requiredScope: 'write' }
);

// DELETE /api/v1/items/:id
export const DELETE = withApiKey(
  async (request, { userId }) => {
    const id = getIdFromUrl(request);

    // Verify ownership
    const existingItem = await inventoryService.getItem(id);
    if (!existingItem || existingItem.userId !== userId) {
      return ApiV1Error.notFound('Item');
    }

    try {
      await inventoryService.deleteItem(id);
      return apiV1Success({ deleted: true });
    } catch {
      return ApiV1Error.internal('Failed to delete item');
    }
  },
  { requiredScope: 'write' }
);
