/**
 * Tests for /api/items/[id]/move endpoint
 *
 * Covers:
 * - POST /api/items/[id]/move - Move item to new location
 * - Destination validation (location, area, container)
 * - Cross-user access prevention
 * - Ownership verification
 */

import { NextResponse } from 'next/server';
import {
  createPostRequest,
  createMockItem,
  createMockLocation,
  createMockArea,
  createMockContainer,
  parseResponse,
  TEST_USER_ID,
  OTHER_USER_ID,
  TEST_ITEM_ID,
  TEST_LOCATION_ID,
  TEST_AREA_ID,
  TEST_CONTAINER_ID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  getItem: jest.fn(),
  getLocation: jest.fn(),
  getArea: jest.fn(),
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

  it('should move item to new location', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const mockLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: TEST_USER_ID });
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
    expect(mockInventoryService.moveItem).toHaveBeenCalledWith({
      itemId: TEST_ITEM_ID,
      toLocationId: TEST_LOCATION_ID,
      toAreaId: undefined,
      toContainerId: undefined,
      actorId: TEST_USER_ID,
      notes: undefined,
    });
  });

  it('should move item to new area', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const mockArea = createMockArea({
      id: TEST_AREA_ID,
      location: { id: TEST_LOCATION_ID, userId: TEST_USER_ID },
    });
    const movedItem = { ...mockItem, currentAreaId: TEST_AREA_ID };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getArea.mockResolvedValueOnce(mockArea);
    mockInventoryService.moveItem.mockResolvedValueOnce(movedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/move`, {
      toAreaId: TEST_AREA_ID,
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
      toLocationId: TEST_LOCATION_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Item not found');
  });

  it('should prevent moving to location owned by another user', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const otherUserLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: OTHER_USER_ID });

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

  it('should prevent moving to area owned by another user', async () => {
    const mockItem = createMockItem({ id: TEST_ITEM_ID, userId: TEST_USER_ID });
    const otherUserArea = createMockArea({
      id: TEST_AREA_ID,
      location: { id: TEST_LOCATION_ID, userId: OTHER_USER_ID },
    });

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getArea.mockResolvedValueOnce(otherUserArea);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/move`, {
      toAreaId: TEST_AREA_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(403);
    expect(data.error).toContain('Cannot move item to an area you do not own');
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
    const mockLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: TEST_USER_ID });
    const movedItem = { ...mockItem, currentLocationId: TEST_LOCATION_ID };

    mockInventoryService.getItem.mockResolvedValueOnce(mockItem);
    mockInventoryService.getLocation.mockResolvedValueOnce(mockLocation);
    mockInventoryService.moveItem.mockResolvedValueOnce(movedItem);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/items/${TEST_ITEM_ID}/move`, {
      toLocationId: TEST_LOCATION_ID,
      notes: 'Moved for renovation',
    });
    await POST(request, { params: Promise.resolve({ id: TEST_ITEM_ID }) });

    expect(mockInventoryService.moveItem).toHaveBeenCalledWith(
      expect.objectContaining({ notes: 'Moved for renovation' })
    );
  });
});
