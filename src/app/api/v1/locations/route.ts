import { ServiceFactory } from '@/lib/service-factory';
import {
  withApiKey,
  apiV1Success,
  parseV1JsonBody,
  ApiV1Error,
} from '@/lib/api/v1-middleware';

/**
 * API v1: Locations (formerly Buildings/Properties)
 * INT-001: REST API - External access to inventory
 *
 * GET /api/v1/locations - List all locations
 * POST /api/v1/locations - Create a new location
 */

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

// GET /api/v1/locations - List locations
export const GET = withApiKey(
  async (_request, { userId }) => {
    const locations = await inventoryService.getUserLocations(userId);

    const data = locations.map((location) => ({
      id: location.id,
      name: location.name,
      type: location.type,
      address: location.address,
      notes: location.notes,
      monthlyCost: location.monthlyCost,
      costStartDate: location.costStartDate,
      createdAt: location.createdAt,
      updatedAt: location.updatedAt,
    }));

    return apiV1Success(data);
  },
  { requiredScope: 'read' }
);

// POST /api/v1/locations - Create location
export const POST = withApiKey(
  async (request, { userId }) => {
    const parsed = await parseV1JsonBody<{
      name: string;
      type?: string;
      address?: string;
      notes?: string;
      monthlyCost?: string;
      costStartDate?: string;
    }>(request);

    if (!parsed.success) return parsed.response;

    const body = parsed.data;

    // Validate required fields
    if (!body.name || typeof body.name !== 'string' || body.name.trim() === '') {
      return ApiV1Error.badRequest('name is required and must be a non-empty string');
    }

    try {
      const location = await inventoryService.createLocation({
        userId,
        name: body.name.trim(),
        type: body.type || 'home',
        address: body.address || undefined,
        notes: body.notes || undefined,
        monthlyCost: body.monthlyCost || undefined,
        costStartDate: body.costStartDate || undefined,
      });

      return apiV1Success(
        {
          id: location.id,
          name: location.name,
          type: location.type,
          address: location.address,
          notes: location.notes,
          monthlyCost: location.monthlyCost,
          costStartDate: location.costStartDate,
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
