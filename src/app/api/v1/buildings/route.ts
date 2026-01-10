import { ServiceFactory } from '@/lib/service-factory';
import {
  withApiKey,
  apiV1Success,
  parseV1JsonBody,
  ApiV1Error,
} from '@/lib/api/v1-middleware';

/**
 * API v1: Buildings (Properties)
 * INT-001: REST API - External access to inventory
 *
 * GET /api/v1/buildings - List all buildings
 * POST /api/v1/buildings - Create a new building
 */

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

// GET /api/v1/buildings - List buildings
export const GET = withApiKey(
  async (_request, { userId }) => {
    const buildings = await inventoryService.getUserBuildings(userId);

    const data = buildings.map((building) => ({
      id: building.id,
      name: building.name,
      type: building.type,
      address: building.address,
      notes: building.notes,
      monthlyCost: building.monthlyCost,
      costStartDate: building.costStartDate,
      createdAt: building.createdAt,
      updatedAt: building.updatedAt,
    }));

    return apiV1Success(data);
  },
  { requiredScope: 'read' }
);

// POST /api/v1/buildings - Create building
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
      const building = await inventoryService.createBuilding({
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
          id: building.id,
          name: building.name,
          type: building.type,
          address: building.address,
          notes: building.notes,
          monthlyCost: building.monthlyCost,
          costStartDate: building.costStartDate,
          createdAt: building.createdAt,
          updatedAt: building.updatedAt,
        },
        201
      );
    } catch {
      return ApiV1Error.internal('Failed to create building');
    }
  },
  { requiredScope: 'write' }
);
