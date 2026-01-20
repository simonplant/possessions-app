/**
 * Tests for /api/locations/[id] endpoints
 *
 * Covers:
 * - GET /api/locations/[id] - Get single location
 * - PUT /api/locations/[id] - Update location
 * - DELETE /api/locations/[id] - Delete location
 * - UUID validation
 * - Ownership verification (explicit 403 for unauthorized)
 * - Data integrity (prevent delete with items/containers)
 */

import { NextResponse } from 'next/server';
import {
  createGetRequest,
  createPutRequest,
  createDeleteRequest,
  createMockLocation,
  createMockItem,
  createMockContainer,
  parseResponse,
  TEST_USER_ID,
  OTHER_USER_ID,
  TEST_LOCATION_ID,
  INVALID_UUID,
  NONEXISTENT_UUID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  getLocation: jest.fn(),
  updateLocation: jest.fn(),
  deleteLocation: jest.fn(),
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

describe('/api/locations/[id]', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/locations/[id]', () => {
    it('should return location for owner', async () => {
      const mockLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: TEST_USER_ID });
      mockInventoryService.getLocation.mockResolvedValueOnce(mockLocation);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/locations/${TEST_LOCATION_ID}`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: mockLocation });
    });

    it('should return 404 for non-existent location', async () => {
      mockInventoryService.getLocation.mockResolvedValueOnce(null);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/locations/${NONEXISTENT_UUID}`);
      const response = await GET(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Location not found');
    });

    it('should return 403 for location owned by another user', async () => {
      const otherUserLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: OTHER_USER_ID });
      mockInventoryService.getLocation.mockResolvedValueOnce(otherUserLocation);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/locations/${TEST_LOCATION_ID}`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid UUID', async () => {
      const { GET } = await import('../route');
      const request = createGetRequest(`/api/locations/${INVALID_UUID}`);
      const response = await GET(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });
  });

  describe('PUT /api/locations/[id]', () => {
    it('should update location for owner', async () => {
      const existingLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: TEST_USER_ID });
      const updatedLocation = { ...existingLocation, name: 'Updated Name' };
      mockInventoryService.getLocation.mockResolvedValueOnce(existingLocation);
      mockInventoryService.updateLocation.mockResolvedValueOnce(updatedLocation);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/locations/${TEST_LOCATION_ID}`, { name: 'Updated Name' });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data.data.name).toBe('Updated Name');
    });

    it('should update storage unit fields', async () => {
      const existingLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: TEST_USER_ID, type: 'storage' });
      const updatedLocation = { ...existingLocation, accessCode: '9999' };
      mockInventoryService.getLocation.mockResolvedValueOnce(existingLocation);
      mockInventoryService.updateLocation.mockResolvedValueOnce(updatedLocation);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/locations/${TEST_LOCATION_ID}`, {
        facilityName: 'NewStore',
        unitNumber: 'B-200',
        accessCode: '9999',
      });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status } = await parseResponse(response);
      expect(status).toBe(200);
      expect(mockInventoryService.updateLocation).toHaveBeenCalledWith(
        TEST_LOCATION_ID,
        expect.objectContaining({
          facilityName: 'NewStore',
          unitNumber: 'B-200',
          accessCode: '9999',
        })
      );
    });

    it('should return 404 for non-existent location', async () => {
      mockInventoryService.getLocation.mockResolvedValueOnce(null);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/locations/${NONEXISTENT_UUID}`, { name: 'Test' });
      const response = await PUT(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Location not found');
    });

    it('should return 403 for location owned by another user', async () => {
      const otherUserLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: OTHER_USER_ID });
      mockInventoryService.getLocation.mockResolvedValueOnce(otherUserLocation);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/locations/${TEST_LOCATION_ID}`, { name: 'Test' });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid UUID', async () => {
      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/locations/${INVALID_UUID}`, { name: 'Test' });
      const response = await PUT(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });
  });

  describe('DELETE /api/locations/[id]', () => {
    it('should delete empty location for owner', async () => {
      const emptyLocation = createMockLocation({
        id: TEST_LOCATION_ID,
        userId: TEST_USER_ID,
        items: [],
        containers: [],
      });
      mockInventoryService.getLocation.mockResolvedValueOnce(emptyLocation);
      mockInventoryService.deleteLocation.mockResolvedValueOnce(undefined);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/locations/${TEST_LOCATION_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data.message).toBe('Location deleted successfully');
    });

    it('should prevent deleting location with items', async () => {
      const locationWithItems = createMockLocation({
        id: TEST_LOCATION_ID,
        userId: TEST_USER_ID,
        items: [createMockItem()],
        containers: [],
      });
      mockInventoryService.getLocation.mockResolvedValueOnce(locationWithItems);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/locations/${TEST_LOCATION_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Cannot delete location with 1 item(s)');
    });

    it('should prevent deleting location with containers', async () => {
      const locationWithContainers = createMockLocation({
        id: TEST_LOCATION_ID,
        userId: TEST_USER_ID,
        items: [],
        containers: [createMockContainer(), createMockContainer()],
      });
      mockInventoryService.getLocation.mockResolvedValueOnce(locationWithContainers);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/locations/${TEST_LOCATION_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Cannot delete location with 2 container(s)');
    });

    it('should return 404 for non-existent location', async () => {
      mockInventoryService.getLocation.mockResolvedValueOnce(null);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/locations/${NONEXISTENT_UUID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Location not found');
    });

    it('should return 403 for location owned by another user', async () => {
      const otherUserLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: OTHER_USER_ID });
      mockInventoryService.getLocation.mockResolvedValueOnce(otherUserLocation);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/locations/${TEST_LOCATION_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid UUID', async () => {
      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/locations/${INVALID_UUID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });
  });
});
