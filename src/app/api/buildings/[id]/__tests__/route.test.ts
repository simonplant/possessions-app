/**
 * Tests for /api/buildings/[id] endpoints
 *
 * Covers:
 * - GET /api/buildings/[id] - Get single building
 * - PUT /api/buildings/[id] - Update building
 * - DELETE /api/buildings/[id] - Delete building
 * - UUID validation
 * - Ownership verification (explicit 403 for unauthorized)
 * - Data integrity (prevent delete with items/containers)
 */

import { NextResponse } from 'next/server';
import {
  createGetRequest,
  createPutRequest,
  createDeleteRequest,
  createMockBuilding,
  createMockItem,
  createMockContainer,
  parseResponse,
  TEST_USER_ID,
  OTHER_USER_ID,
  TEST_BUILDING_ID,
  INVALID_UUID,
  NONEXISTENT_UUID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  getBuilding: jest.fn(),
  updateBuilding: jest.fn(),
  deleteBuilding: jest.fn(),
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

describe('/api/buildings/[id]', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/buildings/[id]', () => {
    it('should return building for owner', async () => {
      const mockBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: TEST_USER_ID });
      mockInventoryService.getBuilding.mockResolvedValueOnce(mockBuilding);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/buildings/${TEST_BUILDING_ID}`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: mockBuilding });
    });

    it('should return 404 for non-existent building', async () => {
      mockInventoryService.getBuilding.mockResolvedValueOnce(null);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/buildings/${NONEXISTENT_UUID}`);
      const response = await GET(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Building not found');
    });

    it('should return 403 for building owned by another user', async () => {
      const otherUserBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: OTHER_USER_ID });
      mockInventoryService.getBuilding.mockResolvedValueOnce(otherUserBuilding);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/buildings/${TEST_BUILDING_ID}`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid UUID', async () => {
      const { GET } = await import('../route');
      const request = createGetRequest(`/api/buildings/${INVALID_UUID}`);
      const response = await GET(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });
  });

  describe('PUT /api/buildings/[id]', () => {
    it('should update building for owner', async () => {
      const existingBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: TEST_USER_ID });
      const updatedBuilding = { ...existingBuilding, name: 'Updated Name' };
      mockInventoryService.getBuilding.mockResolvedValueOnce(existingBuilding);
      mockInventoryService.updateBuilding.mockResolvedValueOnce(updatedBuilding);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/buildings/${TEST_BUILDING_ID}`, { name: 'Updated Name' });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data.data.name).toBe('Updated Name');
    });

    it('should update storage unit fields', async () => {
      const existingBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: TEST_USER_ID, type: 'storage' });
      const updatedBuilding = { ...existingBuilding, accessCode: '9999' };
      mockInventoryService.getBuilding.mockResolvedValueOnce(existingBuilding);
      mockInventoryService.updateBuilding.mockResolvedValueOnce(updatedBuilding);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/buildings/${TEST_BUILDING_ID}`, {
        facilityName: 'NewStore',
        unitNumber: 'B-200',
        accessCode: '9999',
      });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status } = await parseResponse(response);
      expect(status).toBe(200);
      expect(mockInventoryService.updateBuilding).toHaveBeenCalledWith(
        TEST_BUILDING_ID,
        expect.objectContaining({
          facilityName: 'NewStore',
          unitNumber: 'B-200',
          accessCode: '9999',
        })
      );
    });

    it('should return 404 for non-existent building', async () => {
      mockInventoryService.getBuilding.mockResolvedValueOnce(null);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/buildings/${NONEXISTENT_UUID}`, { name: 'Test' });
      const response = await PUT(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Building not found');
    });

    it('should return 403 for building owned by another user', async () => {
      const otherUserBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: OTHER_USER_ID });
      mockInventoryService.getBuilding.mockResolvedValueOnce(otherUserBuilding);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/buildings/${TEST_BUILDING_ID}`, { name: 'Test' });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid UUID', async () => {
      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/buildings/${INVALID_UUID}`, { name: 'Test' });
      const response = await PUT(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });
  });

  describe('DELETE /api/buildings/[id]', () => {
    it('should delete empty building for owner', async () => {
      const emptyBuilding = createMockBuilding({
        id: TEST_BUILDING_ID,
        userId: TEST_USER_ID,
        items: [],
        containers: [],
      });
      mockInventoryService.getBuilding.mockResolvedValueOnce(emptyBuilding);
      mockInventoryService.deleteBuilding.mockResolvedValueOnce(undefined);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/buildings/${TEST_BUILDING_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data.message).toBe('Building deleted successfully');
    });

    it('should prevent deleting building with items', async () => {
      const buildingWithItems = createMockBuilding({
        id: TEST_BUILDING_ID,
        userId: TEST_USER_ID,
        items: [createMockItem()],
        containers: [],
      });
      mockInventoryService.getBuilding.mockResolvedValueOnce(buildingWithItems);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/buildings/${TEST_BUILDING_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Cannot delete building with 1 item(s)');
    });

    it('should prevent deleting building with containers', async () => {
      const buildingWithContainers = createMockBuilding({
        id: TEST_BUILDING_ID,
        userId: TEST_USER_ID,
        items: [],
        containers: [createMockContainer(), createMockContainer()],
      });
      mockInventoryService.getBuilding.mockResolvedValueOnce(buildingWithContainers);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/buildings/${TEST_BUILDING_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Cannot delete building with 2 container(s)');
    });

    it('should return 404 for non-existent building', async () => {
      mockInventoryService.getBuilding.mockResolvedValueOnce(null);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/buildings/${NONEXISTENT_UUID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Building not found');
    });

    it('should return 403 for building owned by another user', async () => {
      const otherUserBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: OTHER_USER_ID });
      mockInventoryService.getBuilding.mockResolvedValueOnce(otherUserBuilding);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/buildings/${TEST_BUILDING_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid UUID', async () => {
      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/buildings/${INVALID_UUID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });
  });
});
