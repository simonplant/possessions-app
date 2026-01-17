/**
 * Tests for /api/locations/[id] endpoints
 *
 * Covers:
 * - GET /api/locations/[id] - Get single location
 * - PUT /api/locations/[id] - Update location
 * - DELETE /api/locations/[id] - Delete location
 * - UUID validation
 * - Ownership verification via building
 */

import { NextResponse } from 'next/server';
import {
  createGetRequest,
  createPutRequest,
  createDeleteRequest,
  createMockLocation,
  parseResponse,
  TEST_USER_ID,
  OTHER_USER_ID,
  TEST_LOCATION_ID,
  TEST_BUILDING_ID,
  INVALID_UUID,
  NONEXISTENT_UUID,
} from '@/lib/test-utils/api-route';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ApiResponse = any; // Simplify type checking for test files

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
    notFound: (resource = 'Resource') =>
      NextResponse.json({ error: `${resource} not found` }, { status: 404 }),
    forbidden: (message = 'Forbidden') =>
      NextResponse.json({ error: message }, { status: 403 }),
  },
}));

describe('/api/locations/[id]', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/locations/[id]', () => {
    it('should return location for owner', async () => {
      const mockLocation = createMockLocation({
        id: TEST_LOCATION_ID,
        buildingId: TEST_BUILDING_ID,
        building: { id: TEST_BUILDING_ID, userId: TEST_USER_ID },
      });
      mockInventoryService.getLocation.mockResolvedValueOnce(mockLocation);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/locations/${TEST_LOCATION_ID}`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: mockLocation });
    });

    it('should return 404 for non-existent location', async () => {
      mockInventoryService.getLocation.mockResolvedValueOnce(null);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/locations/${NONEXISTENT_UUID}`);
      const response = await GET(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Location not found');
    });

    it('should return 403 for location in building owned by another user', async () => {
      const otherUserLocation = createMockLocation({
        id: TEST_LOCATION_ID,
        building: { id: TEST_BUILDING_ID, userId: OTHER_USER_ID },
      });
      mockInventoryService.getLocation.mockResolvedValueOnce(otherUserLocation);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/locations/${TEST_LOCATION_ID}`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid UUID', async () => {
      const { GET } = await import('../route');
      const request = createGetRequest(`/api/locations/${INVALID_UUID}`);
      const response = await GET(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });
  });

  describe('PUT /api/locations/[id]', () => {
    it('should update location for owner', async () => {
      const existingLocation = createMockLocation({
        id: TEST_LOCATION_ID,
        building: { id: TEST_BUILDING_ID, userId: TEST_USER_ID },
      });
      const updatedLocation = { ...existingLocation, name: 'Updated Room' };
      mockInventoryService.getLocation.mockResolvedValueOnce(existingLocation);
      mockInventoryService.updateLocation.mockResolvedValueOnce(updatedLocation);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/locations/${TEST_LOCATION_ID}`, { name: 'Updated Room' });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(200);
      expect(data.data.name).toBe('Updated Room');
    });

    it('should update location with all fields', async () => {
      const existingLocation = createMockLocation({
        id: TEST_LOCATION_ID,
        building: { id: TEST_BUILDING_ID, userId: TEST_USER_ID },
      });
      const updatedLocation = {
        ...existingLocation,
        name: 'Master Bedroom',
        type: 'bedroom',
        description: 'Main bedroom on second floor',
        floor: '2',
      };
      mockInventoryService.getLocation.mockResolvedValueOnce(existingLocation);
      mockInventoryService.updateLocation.mockResolvedValueOnce(updatedLocation);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/locations/${TEST_LOCATION_ID}`, {
        name: 'Master Bedroom',
        type: 'bedroom',
        description: 'Main bedroom on second floor',
        floor: '2',
      });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(200);
      expect(mockInventoryService.updateLocation).toHaveBeenCalledWith(
        TEST_LOCATION_ID,
        {
          name: 'Master Bedroom',
          type: 'bedroom',
          description: 'Main bedroom on second floor',
          floor: '2',
        }
      );
    });

    it('should return 404 for non-existent location', async () => {
      mockInventoryService.getLocation.mockResolvedValueOnce(null);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/locations/${NONEXISTENT_UUID}`, { name: 'Test' });
      const response = await PUT(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Location not found');
    });

    it('should return 403 for location in building owned by another user', async () => {
      const otherUserLocation = createMockLocation({
        id: TEST_LOCATION_ID,
        building: { id: TEST_BUILDING_ID, userId: OTHER_USER_ID },
      });
      mockInventoryService.getLocation.mockResolvedValueOnce(otherUserLocation);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/locations/${TEST_LOCATION_ID}`, { name: 'Test' });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid UUID', async () => {
      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/locations/${INVALID_UUID}`, { name: 'Test' });
      const response = await PUT(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });

    it('should return 400 for invalid JSON body', async () => {
      const existingLocation = createMockLocation({
        id: TEST_LOCATION_ID,
        building: { id: TEST_BUILDING_ID, userId: TEST_USER_ID },
      });
      mockInventoryService.getLocation.mockResolvedValueOnce(existingLocation);

      const { NextRequest } = await import('next/server');
      const request = new NextRequest(`http://localhost:3000/api/locations/${TEST_LOCATION_ID}`, {
        method: 'PUT',
        body: 'invalid json{',
        headers: { 'Content-Type': 'application/json' },
      });

      const { PUT } = await import('../route');
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(400);
      expect(data.error).toBe('Invalid JSON body');
    });
  });

  describe('DELETE /api/locations/[id]', () => {
    it('should delete location for owner', async () => {
      const mockLocation = createMockLocation({
        id: TEST_LOCATION_ID,
        building: { id: TEST_BUILDING_ID, userId: TEST_USER_ID },
      });
      mockInventoryService.getLocation.mockResolvedValueOnce(mockLocation);
      mockInventoryService.deleteLocation.mockResolvedValueOnce(undefined);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/locations/${TEST_LOCATION_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(200);
      expect(data.message).toBe('Location deleted successfully');
    });

    it('should return 404 for non-existent location', async () => {
      mockInventoryService.getLocation.mockResolvedValueOnce(null);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/locations/${NONEXISTENT_UUID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Location not found');
    });

    it('should return 403 for location in building owned by another user', async () => {
      const otherUserLocation = createMockLocation({
        id: TEST_LOCATION_ID,
        building: { id: TEST_BUILDING_ID, userId: OTHER_USER_ID },
      });
      mockInventoryService.getLocation.mockResolvedValueOnce(otherUserLocation);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/locations/${TEST_LOCATION_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid UUID', async () => {
      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/locations/${INVALID_UUID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });
  });
});
