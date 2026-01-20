/**
 * Tests for /api/containers/[id]/move endpoint
 *
 * Covers:
 * - POST /api/containers/[id]/move - Move a container to a new location
 * - Ownership verification (explicit 403)
 */

import { NextResponse } from 'next/server';
import {
  createPostRequest,
  createMockContainer,
  parseResponse,
  TEST_USER_ID,
  OTHER_USER_ID,
  TEST_CONTAINER_ID,
  TEST_LOCATION_ID,
  TEST_AREA_ID,
  NONEXISTENT_UUID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  getContainer: jest.fn(),
  moveContainer: jest.fn(),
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
  verifyOwnershipExplicit: jest.fn((resource, resourceUserId, currentUserId, resourceName = 'Resource') => {
    if (!resource) {
      return {
        success: false,
        response: NextResponse.json({ error: `${resourceName} not found` }, { status: 404 }),
      };
    }
    if (resourceUserId !== currentUserId) {
      return {
        success: false,
        response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
      };
    }
    return { success: true, resource };
  }),
}));

describe('POST /api/containers/[id]/move', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should move container to new location', async () => {
    const existingContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: TEST_USER_ID,
    });
    const movedContainer = {
      ...existingContainer,
      currentLocationId: 'new-location-id',
    };

    mockInventoryService.getContainer.mockResolvedValueOnce(existingContainer);
    mockInventoryService.moveContainer.mockResolvedValueOnce(movedContainer);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/containers/${TEST_CONTAINER_ID}/move`, {
      toLocationId: 'new-location-id',
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data.currentLocationId).toBe('new-location-id');
    expect(mockInventoryService.moveContainer).toHaveBeenCalledWith({
      containerId: TEST_CONTAINER_ID,
      toLocationId: 'new-location-id',
      toAreaId: undefined,
      actorId: TEST_USER_ID,
      evidencePhotoUrl: undefined,
    });
  });

  it('should move container to new area', async () => {
    const existingContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: TEST_USER_ID,
    });
    const movedContainer = {
      ...existingContainer,
      currentAreaId: TEST_AREA_ID,
    };

    mockInventoryService.getContainer.mockResolvedValueOnce(existingContainer);
    mockInventoryService.moveContainer.mockResolvedValueOnce(movedContainer);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/containers/${TEST_CONTAINER_ID}/move`, {
      toLocationId: TEST_LOCATION_ID,
      toAreaId: TEST_AREA_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

    const { status } = await parseResponse(response);
    expect(status).toBe(200);
    expect(mockInventoryService.moveContainer).toHaveBeenCalledWith(
      expect.objectContaining({
        toAreaId: TEST_AREA_ID,
      })
    );
  });

  it('should move container with evidence photo', async () => {
    const existingContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: TEST_USER_ID,
    });
    const movedContainer = { ...existingContainer };

    mockInventoryService.getContainer.mockResolvedValueOnce(existingContainer);
    mockInventoryService.moveContainer.mockResolvedValueOnce(movedContainer);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/containers/${TEST_CONTAINER_ID}/move`, {
      toLocationId: TEST_LOCATION_ID,
      evidencePhotoUrl: 'https://example.com/photo.jpg',
    });
    await POST(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

    expect(mockInventoryService.moveContainer).toHaveBeenCalledWith(
      expect.objectContaining({
        evidencePhotoUrl: 'https://example.com/photo.jpg',
      })
    );
  });

  it('should return 404 for non-existent container', async () => {
    mockInventoryService.getContainer.mockResolvedValueOnce(null);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/containers/${NONEXISTENT_UUID}/move`, {
      toLocationId: TEST_LOCATION_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Container not found');
  });

  it('should return 403 for container owned by another user', async () => {
    const otherUserContainer = createMockContainer({
      id: TEST_CONTAINER_ID,
      userId: OTHER_USER_ID,
    });
    mockInventoryService.getContainer.mockResolvedValueOnce(otherUserContainer);

    const { POST } = await import('../route');
    const request = createPostRequest(`/api/containers/${TEST_CONTAINER_ID}/move`, {
      toLocationId: TEST_LOCATION_ID,
    });
    const response = await POST(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

    const { status, data } = await parseResponse(response);
    expect(status).toBe(403);
    expect(data.error).toBe('Forbidden');
  });
});
