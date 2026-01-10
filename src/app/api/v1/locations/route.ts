import { ServiceFactory } from '@/lib/service-factory';
import {
  withApiKey,
  apiV1Success,
  parseV1JsonBody,
  ApiV1Error,
} from '@/lib/api/v1-middleware';

/**
 * API v1: Locations
 * INT-001: REST API - External access to inventory
 *
 * GET /api/v1/locations - List all locations
 * POST /api/v1/locations - Create a new location
 */

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

// GET /api/v1/locations - List locations
export const GET = withApiKey(
  async (request, { userId }) => {
    const { searchParams } = request.nextUrl;
    const buildingId = searchParams.get('buildingId') || undefined;

    // Get user's buildings first to verify ownership
    const buildings = await inventoryService.getUserBuildings(userId);
    const userBuildingIds = new Set(buildings.map((b) => b.id));

    // If buildingId specified, verify ownership
    if (buildingId && !userBuildingIds.has(buildingId)) {
      return ApiV1Error.forbidden('Building not found or not owned');
    }

    // Get locations for specified building or all user's buildings
    let allLocations: Awaited<ReturnType<typeof inventoryService.getBuildingLocations>>[] = [];

    if (buildingId) {
      const locations = await inventoryService.getBuildingLocations(buildingId);
      allLocations = [locations];
    } else {
      // Get locations for all user's buildings
      for (const building of buildings) {
        const locations = await inventoryService.getBuildingLocations(building.id);
        allLocations.push(locations);
      }
    }

    const locations = allLocations.flat().map((location) => ({
      id: location.id,
      name: location.name,
      type: location.type,
      buildingId: location.buildingId,
      floor: location.floor,
      description: location.description,
      createdAt: location.createdAt,
      updatedAt: location.updatedAt,
    }));

    return apiV1Success(locations);
  },
  { requiredScope: 'read' }
);

// POST /api/v1/locations - Create location
export const POST = withApiKey(
  async (request, { userId }) => {
    const parsed = await parseV1JsonBody<{
      name: string;
      buildingId: string;
      parentLocationId?: string;
      floor?: string;
      notes?: string;
    }>(request);

    if (!parsed.success) return parsed.response;

    const body = parsed.data;

    // Validate required fields
    if (!body.name || typeof body.name !== 'string' || body.name.trim() === '') {
      return ApiV1Error.badRequest('name is required and must be a non-empty string');
    }

    if (!body.buildingId || typeof body.buildingId !== 'string') {
      return ApiV1Error.badRequest('buildingId is required');
    }

    // Verify building ownership
    const buildings = await inventoryService.getUserBuildings(userId);
    if (!buildings.some((b) => b.id === body.buildingId)) {
      return ApiV1Error.badRequest('Invalid buildingId - building not found or not owned');
    }

    try {
      const location = await inventoryService.createLocation({
        name: body.name.trim(),
        buildingId: body.buildingId,
        type: body.parentLocationId ? 'section' : null,
        floor: body.floor || null,
        description: body.notes || null,
      });

      return apiV1Success(
        {
          id: location.id,
          name: location.name,
          type: location.type,
          buildingId: location.buildingId,
          floor: location.floor,
          description: location.description,
          createdAt: location.createdAt,
          updatedAt: location.updatedAt,
        },
        201
      );
    } catch {
      return ApiV1Error.internal('Failed to create location');
    }
  },
  { requiredScope: 'write' }
);
