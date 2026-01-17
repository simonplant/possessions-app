/**
 * Tests for /api/items/bulk endpoint
 *
 * Covers:
 * - POST /api/items/bulk - Bulk operations on items
 * - Input validation (action, itemIds, data)
 * - Bulk operation limits
 * - Action-specific validation
 */

import { NextResponse } from 'next/server';
import {
  createPostRequest,
  createMockItem,
  parseResponse,
  TEST_USER_ID,
  TEST_ITEM_ID,
  TEST_LOCATION_ID,
  TEST_CONTAINER_ID,
} from '@/lib/test-utils/api-route';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ApiResponse = any; // Simplify type checking for test files

// Mock db query for ownership verification
const mockDbQuery = {
  items: {
    findMany: jest.fn(),
  },
};

const mockDb = {
  query: mockDbQuery,
  delete: jest.fn(() => ({
    where: jest.fn().mockResolvedValue(undefined),
  })),
  update: jest.fn(() => ({
    set: jest.fn(() => ({
      where: jest.fn().mockResolvedValue(undefined),
    })),
  })),
};

// Mock services
const mockInventoryService = {
  getLocation: jest.fn(),
  getContainer: jest.fn(),
};

const mockCategorizationService = {
  bulkAssignCategory: jest.fn(),
};

jest.mock('@/db/client', () => ({
  db: mockDb,
}));

jest.mock('@/db/schema', () => ({
  items: {},
  ItemState: {},
}));

jest.mock('drizzle-orm', () => ({
  eq: jest.fn(),
  and: jest.fn(),
  inArray: jest.fn(),
}));

jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn(() => ({
      getInventoryService: jest.fn(() => mockInventoryService),
      getCategorizationService: jest.fn(() => mockCategorizationService),
    })),
  },
}));

// Mock middleware
jest.mock('@/lib/api', () => ({
  withAuth: jest.fn((handler) => async (request: Request) => {
    return handler(request, { userId: TEST_USER_ID, session: { user: { id: TEST_USER_ID } } });
  }),
  parseJsonBody: jest.fn(async <T>(request: Request) => {
    try {
      const data = await request.json();
      return { success: true, data: data as T };
    } catch {
      return {
        success: false,
        response: NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }),
      };
    }
  }),
  ApiError: {
    badRequest: (message = 'Bad request') =>
      NextResponse.json({ error: message }, { status: 400 }),
    forbidden: (message = 'Forbidden') =>
      NextResponse.json({ error: message }, { status: 403 }),
  },
}));

describe('POST /api/items/bulk', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should delete items in bulk', async () => {
    const itemIds = [TEST_ITEM_ID, '550e8400-e29b-41d4-a716-446655440005'];
    const mockItems = itemIds.map(id => createMockItem({ id, userId: TEST_USER_ID }));
    mockDbQuery.items.findMany.mockResolvedValueOnce(mockItems);

    const { POST } = await import('../route');
    const request = createPostRequest('/api/items/bulk', {
      action: 'delete',
      itemIds,
    });
    const response = await POST(request);

    const { status, data } = await parseResponse<ApiResponse>(response);
    expect(status).toBe(200);
    expect(data.deleted).toBe(2);
  });

  it('should update state in bulk', async () => {
    const itemIds = [TEST_ITEM_ID];
    const mockItems = [createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID })];
    mockDbQuery.items.findMany.mockResolvedValueOnce(mockItems);

    const { POST } = await import('../route');
    const request = createPostRequest('/api/items/bulk', {
      action: 'updateState',
      itemIds,
      data: { state: 'PACKED' },
    });
    const response = await POST(request);

    const { status, data } = await parseResponse<ApiResponse>(response);
    expect(status).toBe(200);
    expect(data.updated).toBe(1);
  });

  it('should move items to location', async () => {
    const itemIds = [TEST_ITEM_ID];
    const mockItems = [createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID })];
    mockDbQuery.items.findMany.mockResolvedValueOnce(mockItems);
    mockInventoryService.getLocation.mockResolvedValueOnce({
      id: TEST_LOCATION_ID,
      building: { userId: TEST_USER_ID },
    });

    const { POST } = await import('../route');
    const request = createPostRequest('/api/items/bulk', {
      action: 'moveToLocation',
      itemIds,
      data: { locationType: 'location', locationId: TEST_LOCATION_ID },
    });
    const response = await POST(request);

    const { status, data } = await parseResponse<ApiResponse>(response);
    expect(status).toBe(200);
    expect(data.updated).toBe(1);
  });

  it('should move items to container', async () => {
    const itemIds = [TEST_ITEM_ID];
    const mockItems = [createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID })];
    mockDbQuery.items.findMany.mockResolvedValueOnce(mockItems);
    mockInventoryService.getContainer.mockResolvedValueOnce({
      id: TEST_CONTAINER_ID,
      userId: TEST_USER_ID,
    });

    const { POST } = await import('../route');
    const request = createPostRequest('/api/items/bulk', {
      action: 'moveToLocation',
      itemIds,
      data: { locationType: 'container', containerId: TEST_CONTAINER_ID },
    });
    const response = await POST(request);

    const { status, data } = await parseResponse<ApiResponse>(response);
    expect(status).toBe(200);
    expect(data.updated).toBe(1);
  });

  it('should assign category in bulk', async () => {
    const itemIds = [TEST_ITEM_ID];
    const mockItems = [createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID })];
    mockDbQuery.items.findMany.mockResolvedValueOnce(mockItems);
    mockCategorizationService.bulkAssignCategory.mockResolvedValueOnce({ updated: 1 });

    const { POST } = await import('../route');
    const request = createPostRequest('/api/items/bulk', {
      action: 'assignCategory',
      itemIds,
      data: { category: 'electronics', subCategory: 'computers' },
    });
    const response = await POST(request);

    const { status, data } = await parseResponse<ApiResponse>(response);
    expect(status).toBe(200);
    expect(data.updated).toBe(1);
  });

  it('should return 400 when action is missing', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest('/api/items/bulk', {
      itemIds: [TEST_ITEM_ID],
    });
    const response = await POST(request);

    const { status, data } = await parseResponse<ApiResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toBe('Action and itemIds are required');
  });

  it('should return 400 when itemIds is empty', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest('/api/items/bulk', {
      action: 'delete',
      itemIds: [],
    });
    const response = await POST(request);

    const { status, data } = await parseResponse<ApiResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toBe('Action and itemIds are required');
  });

  it('should return 400 for invalid action', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest('/api/items/bulk', {
      action: 'invalidAction',
      itemIds: [TEST_ITEM_ID],
    });
    const response = await POST(request);

    const { status, data } = await parseResponse<ApiResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toContain('Invalid action');
  });

  it('should return 400 when exceeding bulk operation limit', async () => {
    const tooManyIds = Array.from({ length: 1001 }, (_, i) => `id-${i}`);

    const { POST } = await import('../route');
    const request = createPostRequest('/api/items/bulk', {
      action: 'delete',
      itemIds: tooManyIds,
    });
    const response = await POST(request);

    const { status, data } = await parseResponse<ApiResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toContain('limited to 1000 items');
  });

  it('should return 403 when items do not belong to user', async () => {
    const itemIds = [TEST_ITEM_ID, '550e8400-e29b-41d4-a716-446655440005'];
    // Return only one item (simulating second item belongs to different user)
    mockDbQuery.items.findMany.mockResolvedValueOnce([
      createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID }),
    ]);

    const { POST } = await import('../route');
    const request = createPostRequest('/api/items/bulk', {
      action: 'delete',
      itemIds,
    });
    const response = await POST(request);

    const { status, data } = await parseResponse<ApiResponse>(response);
    expect(status).toBe(403);
    expect(data.error).toBe('Forbidden');
  });

  it('should return 400 when state is missing for updateState', async () => {
    const itemIds = [TEST_ITEM_ID];
    const mockItems = [createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID })];
    mockDbQuery.items.findMany.mockResolvedValueOnce(mockItems);

    const { POST } = await import('../route');
    const request = createPostRequest('/api/items/bulk', {
      action: 'updateState',
      itemIds,
      data: {},
    });
    const response = await POST(request);

    const { status, data } = await parseResponse<ApiResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toBe('State is required for updateState action');
  });

  it('should return 400 when locationType is missing for moveToLocation', async () => {
    const itemIds = [TEST_ITEM_ID];
    const mockItems = [createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID })];
    mockDbQuery.items.findMany.mockResolvedValueOnce(mockItems);

    const { POST } = await import('../route');
    const request = createPostRequest('/api/items/bulk', {
      action: 'moveToLocation',
      itemIds,
      data: {},
    });
    const response = await POST(request);

    const { status, data } = await parseResponse<ApiResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toBe('Location type is required for moveToLocation action');
  });

  it('should return 400 when category is missing for assignCategory', async () => {
    const itemIds = [TEST_ITEM_ID];
    const mockItems = [createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID })];
    mockDbQuery.items.findMany.mockResolvedValueOnce(mockItems);

    const { POST } = await import('../route');
    const request = createPostRequest('/api/items/bulk', {
      action: 'assignCategory',
      itemIds,
      data: {},
    });
    const response = await POST(request);

    const { status, data } = await parseResponse<ApiResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toBe('category is required for assignCategory action');
  });
});
