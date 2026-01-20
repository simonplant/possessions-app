import { ServiceFactory } from '@/lib/service-factory';
import {
  withApiKey,
  apiV1Success,
  parseV1JsonBody,
  ApiV1Error,
} from '@/lib/api/v1-middleware';

/**
 * API v1: Containers
 * INT-001: REST API - External access to inventory
 *
 * GET /api/v1/containers - List all containers
 * POST /api/v1/containers - Create a new container
 */

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

// GET /api/v1/containers - List containers
export const GET = withApiKey(
  async (request, { userId }) => {
    const { searchParams } = request.nextUrl;
    const locationId = searchParams.get('locationId') || undefined;
    const areaId = searchParams.get('areaId') || undefined;

    const containers = await inventoryService.getUserContainers(userId);

    // Filter by locationId or areaId if provided
    let filteredContainers = containers;
    if (locationId) {
      filteredContainers = filteredContainers.filter((c) => c.currentLocationId === locationId);
    }
    if (areaId) {
      filteredContainers = filteredContainers.filter((c) => c.currentAreaId === areaId);
    }

    const data = filteredContainers.map((container) => ({
      id: container.id,
      name: container.name,
      type: container.type,
      isSealed: container.isSealed,
      isPacked: container.isPacked,
      locationId: container.currentLocationId,
      areaId: container.currentAreaId,
      label: container.label,
      description: container.description,
      createdAt: container.createdAt,
      updatedAt: container.updatedAt,
    }));

    return apiV1Success(data);
  },
  { requiredScope: 'read' }
);

// POST /api/v1/containers - Create container
export const POST = withApiKey(
  async (request, { userId }) => {
    const parsed = await parseV1JsonBody<{
      name: string;
      type?: string;
      locationId?: string;
      areaId?: string;
      notes?: string;
    }>(request);

    if (!parsed.success) return parsed.response;

    const body = parsed.data;

    // Validate required fields
    if (!body.name || typeof body.name !== 'string' || body.name.trim() === '') {
      return ApiV1Error.badRequest('name is required and must be a non-empty string');
    }

    // Verify location ownership if provided
    if (body.locationId) {
      const locations = await inventoryService.getUserLocations(userId);
      if (!locations.some((l) => l.id === body.locationId)) {
        return ApiV1Error.badRequest('Invalid locationId - location not found or not owned');
      }
    }

    try {
      const container = await inventoryService.createContainer({
        userId,
        name: body.name.trim(),
        type: body.type || 'box',
        currentLocationId: body.locationId || null,
        currentAreaId: body.areaId || null,
        description: body.notes || null,
      });

      return apiV1Success(
        {
          id: container.id,
          name: container.name,
          type: container.type,
          isSealed: container.isSealed,
          isPacked: container.isPacked,
          locationId: container.currentLocationId,
          areaId: container.currentAreaId,
          label: container.label,
          description: container.description,
          createdAt: container.createdAt,
          updatedAt: container.updatedAt,
        },
        201
      );
    } catch {
      return ApiV1Error.internal('Failed to create container');
    }
  },
  { requiredScope: 'write' }
);
