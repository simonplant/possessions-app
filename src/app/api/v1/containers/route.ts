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
    const buildingId = searchParams.get('buildingId') || undefined;
    const locationId = searchParams.get('locationId') || undefined;

    const containers = await inventoryService.getUserContainers(userId);

    // Filter by buildingId or locationId if provided
    let filteredContainers = containers;
    if (buildingId) {
      filteredContainers = filteredContainers.filter((c) => c.currentBuildingId === buildingId);
    }
    if (locationId) {
      filteredContainers = filteredContainers.filter((c) => c.currentLocationId === locationId);
    }

    const data = filteredContainers.map((container) => ({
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
      buildingId?: string;
      locationId?: string;
      notes?: string;
    }>(request);

    if (!parsed.success) return parsed.response;

    const body = parsed.data;

    // Validate required fields
    if (!body.name || typeof body.name !== 'string' || body.name.trim() === '') {
      return ApiV1Error.badRequest('name is required and must be a non-empty string');
    }

    // Verify building ownership if provided
    if (body.buildingId) {
      const buildings = await inventoryService.getUserBuildings(userId);
      if (!buildings.some((b) => b.id === body.buildingId)) {
        return ApiV1Error.badRequest('Invalid buildingId - building not found or not owned');
      }
    }

    try {
      const container = await inventoryService.createContainer({
        userId,
        name: body.name.trim(),
        type: body.type || 'box',
        currentBuildingId: body.buildingId || null,
        currentLocationId: body.locationId || null,
        description: body.notes || null,
      });

      return apiV1Success(
        {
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
        },
        201
      );
    } catch {
      return ApiV1Error.internal('Failed to create container');
    }
  },
  { requiredScope: 'write' }
);
