import { ServiceFactory } from '@/lib/service-factory';
import {
  withApiKey,
  apiV1Success,
  apiV1Paginated,
  parseV1JsonBody,
  ApiV1Error,
} from '@/lib/api/v1-middleware';

/**
 * API v1: Items
 * INT-001: REST API - External access to inventory
 *
 * GET /api/v1/items - List all items
 * POST /api/v1/items - Create a new item
 */

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();

// GET /api/v1/items - List items with pagination
export const GET = withApiKey(
  async (request, { userId }) => {
    const { searchParams } = request.nextUrl;
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '50', 10)));
    const category = searchParams.get('category') || undefined;
    const state = searchParams.get('state') || undefined;
    const locationId = searchParams.get('locationId') || undefined;
    const areaId = searchParams.get('areaId') || undefined;

    // Get items with offset pagination
    const allItems = await inventoryService.getUserItems(userId);

    // Filter items
    let filteredItems = allItems;
    if (category) {
      filteredItems = filteredItems.filter((item) => item.category === category);
    }
    if (state) {
      filteredItems = filteredItems.filter((item) => item.state === state);
    }
    if (locationId) {
      filteredItems = filteredItems.filter((item) => item.currentLocationId === locationId);
    }
    if (areaId) {
      filteredItems = filteredItems.filter((item) => item.currentAreaId === areaId);
    }

    const total = filteredItems.length;
    const offset = (page - 1) * limit;
    const paginatedItems = filteredItems.slice(offset, offset + limit);

    // Transform items to API v1 format
    const items = paginatedItems.map((item) => ({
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
    }));

    return apiV1Paginated(items, {
      page,
      limit,
      total,
      hasMore: offset + limit < total,
    });
  },
  { requiredScope: 'read' }
);

// POST /api/v1/items - Create item
export const POST = withApiKey(
  async (request, { userId }) => {
    const parsed = await parseV1JsonBody<{
      name: string;
      category?: string;
      state?: string;
      value?: string;
      purchaseDate?: string;
      notes?: string;
      locationId?: string;
      areaId?: string;
      containerId?: string;
      images?: string[];
    }>(request);

    if (!parsed.success) return parsed.response;

    const body = parsed.data;

    // Validate required fields
    if (!body.name || typeof body.name !== 'string' || body.name.trim() === '') {
      return ApiV1Error.badRequest('name is required and must be a non-empty string');
    }

    // Validate locationId ownership if provided
    if (body.locationId) {
      const locations = await inventoryService.getUserLocations(userId);
      if (!locations.some((l) => l.id === body.locationId)) {
        return ApiV1Error.badRequest('Invalid locationId - location not found or not owned');
      }
    }

    try {
      const item = await inventoryService.createItem({
        userId,
        name: body.name.trim(),
        category: body.category || null,
        state: (body.state as 'ACTIVE' | 'PACKED' | 'STORED') || 'ACTIVE',
        value: body.value || null,
        purchaseDate: body.purchaseDate || null,
        notes: body.notes || null,
        currentLocationId: body.locationId || null,
        currentAreaId: body.areaId || null,
        currentContainerId: body.containerId || null,
        images: body.images || [],
      });

      return apiV1Success(
        {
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
        },
        201
      );
    } catch {
      return ApiV1Error.internal('Failed to create item');
    }
  },
  { requiredScope: 'write' }
);
