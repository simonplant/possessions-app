/**
 * Tests for /api/items/[id]/move endpoint
 *
 * Covers:
 * - POST /api/items/[id]/move - Move item to new location
 * - Destination validation (building, location, container)
 * - Cross-user access prevention
 * - Ownership verification
 */

import { NextResponse } from 'next/server';
import {
  createPostRequest,
  createMockItem,
  createMockBuilding,
  createMockLocation,
  createMockContainer,
  parseResponse,
  TEST_USER_ID,
  OTHER_USER_ID,
  TEST_ITEM_ID,
  TEST_BUILDING_ID,
  TEST_LOCATION_ID,
  TEST_CONTAINER_ID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  getItem: jest.fn(),
  getBuilding: jest.fn(),
  getLocation: jest.fn(),
  getContainer: jest.fn(),
  moveItem: jest.fn(),
};

jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn(() => ({
      getInventoryService: jest.fn(() => mockInventoryService),
    })),
  },
}));

// Mock middleware
jest.mock('@/lib/api', () => ({
  withAuth: jest.fn((handler) => async (request: Request, context?: { params?: Promise<unknown> }) => {
    const params = context?.params ? await context.params : undefined;
    return handler(request, { userId: TEST_USER_ID, session: { user: { id: TEST_USER_ID } } }, params);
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
  verifyOwnership: jest.fn((resource, resourceUserId, currentUserId, resourceName = 'Resource') => {
    if (!resource || resourceUserId !== currentUserId) {
      return {
        success: false,
        response: NextResponse.json({ error: `${resourceName} not found` }, { status: 404 }),
      };
    }
    return { success: true, resource };
  }),
  ApiError: {
    badRequest: (message = 'Bad request') =>
      NextResponse.json({ error: message }, { status: 400 }),
    forbidden: (message = 'Forbidden') =>
      NextResponse.json({ error: message }, { status: 403 }),
    notFound: (resource = 'Resource') =>
      NextResponse.json({ error: `${resource} not found` }, { status: 404 }),
  },
}));

describe('POST /api/items/[id]/move', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should move item to new building', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const mockBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: TEST_USER_ID });
    const movedItem = { ...mockItem, currentBuildingId: TEST_BUILDING_ID };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getBuilding.mockResolvedValueOnce(mockBuilding);
    mockInventoryService.moveItem.mockResolvedValueOnce(movedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/move`, {
      toBuildingId: TEST_BUILDING_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.message).toBe('Item moved successfully');
    expect(mockInventoryService.moveItem).toHaveBeenCalledWith({
      itemId: TEST_ITEM_ID,
      toBuildingId: TEST_BUILDING_ID,
      toLocationId: undefined,
      toContainerId: undefined,
      actorId: TEST_USER_ID,
      notes: undefined,
    });
  });

  it('should move item to new location', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const mockLocation = createMockLocation({
      id: TEST_LOCATION_ID,
      building: { id: TEST_BUILDING_ID, userId: TEST_USER_ID },
    });
    const movedItem = { ...mockItem, currentLocationId: TEST_LOCATION_ID };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getLocation.mockResolvedValueOnce(mockLocation);
    mockInventoryService.moveItem.mockResolvedValueOnce(movedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/move`, {
      toLocationId: TEST_LOCATION_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.message).toBe('Item moved successfully');
  });

  it('should move item to container', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const mockContainer = createMockContainer({ id: TEST_CONTAINER_ID, userId: TEST_USER_ID });
    const movedItem = { ...mockItem, currentContainerId: TEST_CONTAINER_ID };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getContainer.mockResolvedValueOnce(mockContainer);
    mockInventoryService.moveItem.mockResolvedValueOnce(movedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/move`, {
      toContainerId: TEST_CONTAINER_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.message).toBe('Item moved successfully');
  });

  it('should require at least one destination', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/move`, {});
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toContain('At least one destination');
  });

  it('should return 404 for non-existent item', async () => {
    mockInventoryService.getItem.mockResolvedValueOnce(null);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/move`, {
      toBuildingId: TEST_BUILDING_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Item not found');
  });

  it('should prevent moving to building owned by another user', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const otherUserBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: OTHER_USER_ID });

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getBuilding.mockResolvedValueOnce(otherUserBuilding);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/move`, {
      toBuildingId: TEST_BUILDING_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(403);
    expect(data.error).toContain('Cannot move item to a building you do not own');
  });

  it('should prevent moving to location owned by another user', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const otherUserLocation = createMockLocation({
      id: TEST_LOCATION_ID,
      building: { id: TEST_BUILDING_ID, userId: OTHER_USER_ID },
    });

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getLocation.mockResolvedValueOnce(otherUserLocation);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/move`, {
      toLocationId: TEST_LOCATION_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(403);
    expect(data.error).toContain('Cannot move item to a location you do not own');
  });

  it('should prevent moving to container owned by another user', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const otherUserContainer = createMockContainer({ id: TEST_CONTAINER_ID, userId: OTHER_USER_ID });

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getContainer.mockResolvedValueOnce(otherUserContainer);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/move`, {
      toContainerId: TEST_CONTAINER_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(403);
    expect(data.error).toContain('Cannot move item to a container you do not own');
  });

  it('should include notes when moving', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const mockBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: TEST_USER_ID });
    const movedItem = { ...mockItem, currentBuildingId: TEST_BUILDING_ID };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getBuilding.mockResolvedValueOnce(mockBuilding);
    mockInventoryService.moveItem.mockResolvedValueOnce(movedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/move`, {
      toBuildingId: TEST_BUILDING_ID,
      notes: 'Moved for renovation',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    expect(mockInventoryService.moveItem).toHaveBeenCalledWith(
      expect.objectContaining({ notes: 'Moved for renovation' })
    );
  });
});
