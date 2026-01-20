import { ServiceFactory } from '@/lib/service-factory';
import {
  withApiKey,
  apiV1Success,
  parseV1JsonBody,
  ApiV1Error,
} from '@/lib/api/v1-middleware';

/**
 * API v1: Areas (formerly Locations)
 * INT-001: REST API - External access to inventory
 *
 * GET /api/v1/areas - List all areas
 * POST /api/v1/areas - Create a new area
 */

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

// GET /api/v1/areas - List areas
export const GET = withApiKey(
  async (request, { userId }) => {
    const { searchParams } = request.nextUrl;
    const locationId = searchParams.get('locationId') || undefined;

    // Get user's locations first to verify ownership
    const locations = await inventoryService.getUserLocations(userId);
    const userLocationIds = new Set(locations.map((l) => l.id));

    // If locationId specified, verify ownership
    if (locationId && !userLocationIds.has(locationId)) {
      return ApiV1Error.forbidden('Location not found or not owned');
    }

    // Get areas for specified location or all user's locations
    let allAreas: Awaited<ReturnType<typeof inventoryService.getLocationAreas>>[] = [];

    if (locationId) {
      const areas = await inventoryService.getLocationAreas(locationId);
      allAreas = [areas];
    } else {
      // Get areas for all user's locations
      for (const location of locations) {
        const areas = await inventoryService.getLocationAreas(location.id);
        allAreas.push(areas);
      }
    }

    const areas = allAreas.flat().map((area) => ({
      id: area.id,
      name: area.name,
      type: area.type,
      locationId: area.locationId,
      floor: area.floor,
      description: area.description,
      createdAt: area.createdAt,
      updatedAt: area.updatedAt,
    }));

    return apiV1Success(areas);
  },
  { requiredScope: 'read' }
);

// POST /api/v1/areas - Create area
export const POST = withApiKey(
  async (request, { userId }) => {
    const parsed = await parseV1JsonBody<{
      name: string;
      locationId: string;
      parentAreaId?: string;
      floor?: string;
      notes?: string;
    }>(request);

    if (!parsed.success) return parsed.response;

    const body = parsed.data;

    // Validate required fields
    if (!body.name || typeof body.name !== 'string' || body.name.trim() === '') {
      return ApiV1Error.badRequest('name is required and must be a non-empty string');
    }

    if (!body.locationId || typeof body.locationId !== 'string') {
      return ApiV1Error.badRequest('locationId is required');
    }

    // Verify location ownership
    const locations = await inventoryService.getUserLocations(userId);
    if (!locations.some((l) => l.id === body.locationId)) {
      return ApiV1Error.badRequest('Invalid locationId - location not found or not owned');
    }

    try {
      const area = await inventoryService.createArea({
        name: body.name.trim(),
        locationId: body.locationId,
        type: body.parentAreaId ? 'section' : null,
        floor: body.floor || null,
        description: body.notes || null,
      });

      return apiV1Success(
        {
          id: area.id,
          name: area.name,
          type: area.type,
          locationId: area.locationId,
          floor: area.floor,
          description: area.description,
          createdAt: area.createdAt,
          updatedAt: area.updatedAt,
        },
        201
      );
    } catch {
      return ApiV1Error.internal('Failed to create area');
    }
  },
  { requiredScope: 'write' }
);
