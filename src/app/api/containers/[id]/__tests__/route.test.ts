/**
 * Tests for /api/containers/[id] endpoints
 *
 * Covers:
 * - GET /api/containers/[id] - Get single container
 * - PUT /api/containers/[id] - Update container
 * - DELETE /api/containers/[id] - Delete container
 * - UUID validation
 * - Ownership verification (explicit 403)
 * - Data integrity (prevent delete with items)
 */

import { NextResponse } from 'next/server';
import {
  createGetRequest,
  createPutRequest,
  createDeleteRequest,
  createMockContainer,
  createMockItem,
  parseResponse,
  TEST_USER_ID,
  OTHER_USER_ID,
  TEST_CONTAINER_ID,
  TEST_BUILDING_ID,
  TEST_LOCATION_ID,
  INVALID_UUID,
  NONEXISTENT_UUID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  getContainer: jest.fn(),
  updateContainer: jest.fn(),
  deleteContainer: jest.fn(),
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
  validateUUIDParam: jest.fn((value: unknown, paramName = 'id') => {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (typeof value !== 'string' || !uuidRegex.test(value)) {
      return {
        success: false,
        response: NextResponse.json(
          { error: `Invalid ${paramName}: must be a valid UUID` },
          { status: 400 }
        ),
      };
    }
    return { success: true, id: value };
  }),
  ApiError: {
    unauthorized: () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    forbidden: (message = 'Forbidden') => NextResponse.json({ error: message }, { status: 403 }),
    notFound: (resource = 'Resource') =>
      NextResponse.json({ error: `${resource} not found` }, { status: 404 }),
    badRequest: (message = 'Bad request') =>
      NextResponse.json({ error: message }, { status: 400 }),
  },
}));

describe('/api/containers/[id]', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/containers/[id]', () => {
    it('should return container for owner', async () => {
      const mockContainer = createMockContainer({ id: TEST_CONTAINER_ID, userId: TEST_USER_ID });
      mockInventoryService.getContainer.mockResolvedValueOnce(mockContainer);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/containers/${TEST_CONTAINER_ID}`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: mockContainer });
    });

    it('should return 404 for non-existent container', async () => {
      mockInventoryService.getContainer.mockResolvedValueOnce(null);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/containers/${NONEXISTENT_UUID}`);
      const response = await GET(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Container not found');
    });

    it('should return 403 for container owned by another user', async () => {
      const otherUserContainer = createMockContainer({ id: TEST_CONTAINER_ID, userId: OTHER_USER_ID });
      mockInventoryService.getContainer.mockResolvedValueOnce(otherUserContainer);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/containers/${TEST_CONTAINER_ID}`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid UUID', async () => {
      const { GET } = await import('../route');
      const request = createGetRequest(`/api/containers/${INVALID_UUID}`);
      const response = await GET(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });
  });

  describe('PUT /api/containers/[id]', () => {
    it('should update container for owner', async () => {
      const existingContainer = createMockContainer({ id: TEST_CONTAINER_ID, userId: TEST_USER_ID });
      const updatedContainer = { ...existingContainer, name: 'Updated Box' };
      mockInventoryService.getContainer.mockResolvedValueOnce(existingContainer);
      mockInventoryService.updateContainer.mockResolvedValueOnce(updatedContainer);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/containers/${TEST_CONTAINER_ID}`, { name: 'Updated Box' });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data.data.name).toBe('Updated Box');
    });

    it('should update container sealed status', async () => {
      const existingContainer = createMockContainer({ id: TEST_CONTAINER_ID, userId: TEST_USER_ID, isSealed: false });
      const updatedContainer = { ...existingContainer, isSealed: true };
      mockInventoryService.getContainer.mockResolvedValueOnce(existingContainer);
      mockInventoryService.updateContainer.mockResolvedValueOnce(updatedContainer);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/containers/${TEST_CONTAINER_ID}`, { isSealed: true });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

      const { status } = await parseResponse(response);
      expect(status).toBe(200);
      expect(mockInventoryService.updateContainer).toHaveBeenCalledWith(
        TEST_CONTAINER_ID,
        expect.objectContaining({ isSealed: true })
      );
    });

    it('should update container location', async () => {
      const existingContainer = createMockContainer({ id: TEST_CONTAINER_ID, userId: TEST_USER_ID });
      const updatedContainer = {
        ...existingContainer,
        currentBuildingId: TEST_BUILDING_ID,
        currentLocationId: TEST_LOCATION_ID,
      };
      mockInventoryService.getContainer.mockResolvedValueOnce(existingContainer);
      mockInventoryService.updateContainer.mockResolvedValueOnce(updatedContainer);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/containers/${TEST_CONTAINER_ID}`, {
        currentBuildingId: TEST_BUILDING_ID,
        currentLocationId: TEST_LOCATION_ID,
      });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

      expect(mockInventoryService.updateContainer).toHaveBeenCalledWith(
        TEST_CONTAINER_ID,
        expect.objectContaining({
          currentBuildingId: TEST_BUILDING_ID,
          currentLocationId: TEST_LOCATION_ID,
        })
      );
    });

    it('should return 404 for non-existent container', async () => {
      mockInventoryService.getContainer.mockResolvedValueOnce(null);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/containers/${NONEXISTENT_UUID}`, { name: 'Test' });
      const response = await PUT(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Container not found');
    });

    it('should return 403 for container owned by another user', async () => {
      const otherUserContainer = createMockContainer({ id: TEST_CONTAINER_ID, userId: OTHER_USER_ID });
      mockInventoryService.getContainer.mockResolvedValueOnce(otherUserContainer);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/containers/${TEST_CONTAINER_ID}`, { name: 'Test' });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid UUID', async () => {
      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/containers/${INVALID_UUID}`, { name: 'Test' });
      const response = await PUT(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });
  });

  describe('DELETE /api/containers/[id]', () => {
    it('should delete empty container for owner', async () => {
      const emptyContainer = createMockContainer({
        id: TEST_CONTAINER_ID,
        userId: TEST_USER_ID,
        items: [],
      });
      mockInventoryService.getContainer.mockResolvedValueOnce(emptyContainer);
      mockInventoryService.deleteContainer.mockResolvedValueOnce(undefined);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/containers/${TEST_CONTAINER_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data.message).toBe('Container deleted successfully');
    });

    it('should prevent deleting container with items', async () => {
      const containerWithItems = createMockContainer({
        id: TEST_CONTAINER_ID,
        userId: TEST_USER_ID,
        items: [createMockItem(), createMockItem(), createMockItem()],
      });
      mockInventoryService.getContainer.mockResolvedValueOnce(containerWithItems);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/containers/${TEST_CONTAINER_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Cannot delete container with 3 item(s)');
    });

    it('should return 404 for non-existent container', async () => {
      mockInventoryService.getContainer.mockResolvedValueOnce(null);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/containers/${NONEXISTENT_UUID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Container not found');
    });

    it('should return 403 for container owned by another user', async () => {
      const otherUserContainer = createMockContainer({ id: TEST_CONTAINER_ID, userId: OTHER_USER_ID });
      mockInventoryService.getContainer.mockResolvedValueOnce(otherUserContainer);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/containers/${TEST_CONTAINER_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_CONTAINER_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid UUID', async () => {
      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/containers/${INVALID_UUID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });
  });
});
