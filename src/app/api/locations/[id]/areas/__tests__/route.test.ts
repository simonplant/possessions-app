/**
 * Tests for /api/locations/[id]/areas endpoints
 *
 * Covers:
 * - GET /api/locations/[id]/areas - List location areas
 * - POST /api/locations/[id]/areas - Create area
 * - Location ownership verification
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  createGetRequest,
  createPostRequest,
  createMockLocation,
  createMockArea,
  parseResponse,
  TEST_USER_ID,
  OTHER_USER_ID,
  TEST_LOCATION_ID,
  TEST_AREA_ID,
  NONEXISTENT_UUID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  getLocation: jest.fn(),
  getLocationAreas: jest.fn(),
  createArea: jest.fn(),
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

describe('/api/locations/[id]/areas', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/locations/[id]/areas', () => {
    it('should return all areas for location', async () => {
      const mockLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: TEST_USER_ID });
      const mockAreas = [
        createMockArea({ id: TEST_AREA_ID, name: 'Living Room' }),
        createMockArea({ id: '550e8400-e29b-41d4-a716-446655440005', name: 'Kitchen' }),
      ];
      mockInventoryService.getLocation.mockResolvedValueOnce(mockLocation);
      mockInventoryService.getLocationAreas.mockResolvedValueOnce(mockAreas);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/locations/${TEST_LOCATION_ID}/areas`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: mockAreas });
      expect(mockInventoryService.getLocationAreas).toHaveBeenCalledWith(TEST_LOCATION_ID);
    });

    it('should return empty array when location has no areas', async () => {
      const mockLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: TEST_USER_ID });
      mockInventoryService.getLocation.mockResolvedValueOnce(mockLocation);
      mockInventoryService.getLocationAreas.mockResolvedValueOnce([]);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/locations/${TEST_LOCATION_ID}/areas`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: [] });
    });

    it('should return 404 for non-existent location', async () => {
      mockInventoryService.getLocation.mockResolvedValueOnce(null);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/locations/${NONEXISTENT_UUID}/areas`);
      const response = await GET(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Location not found');
    });

    it('should return 403 for location owned by another user', async () => {
      const otherUserLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: OTHER_USER_ID });
      mockInventoryService.getLocation.mockResolvedValueOnce(otherUserLocation);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/locations/${TEST_LOCATION_ID}/areas`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });
  });

  describe('POST /api/locations/[id]/areas', () => {
    it('should create area in location', async () => {
      const mockLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: TEST_USER_ID });
      const newArea = createMockArea({
        id: TEST_AREA_ID,
        locationId: TEST_LOCATION_ID,
        name: 'Bedroom',
        type: 'room',
      });
      mockInventoryService.getLocation.mockResolvedValueOnce(mockLocation);
      mockInventoryService.createArea.mockResolvedValueOnce(newArea);

      const { POST } = await import('../route');
      const request = createPostRequest(`/api/locations/${TEST_LOCATION_ID}/areas`, {
        name: 'Bedroom',
        type: 'room',
      });
      const response = await POST(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(201);
      expect(data).toEqual({ data: newArea });
      expect(mockInventoryService.createArea).toHaveBeenCalledWith({
        locationId: TEST_LOCATION_ID,
        name: 'Bedroom',
        type: 'room',
        description: undefined,
        floor: undefined,
      });
    });

    it('should create area with all fields', async () => {
      const mockLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: TEST_USER_ID });
      const newArea = createMockArea({
        id: TEST_AREA_ID,
        name: 'Attic',
        type: 'storage',
        description: 'Main attic space',
        floor: '3',
      });
      mockInventoryService.getLocation.mockResolvedValueOnce(mockLocation);
      mockInventoryService.createArea.mockResolvedValueOnce(newArea);

      const { POST } = await import('../route');
      const request = createPostRequest(`/api/locations/${TEST_LOCATION_ID}/areas`, {
        name: 'Attic',
        type: 'storage',
        description: 'Main attic space',
        floor: '3',
      });
      const response = await POST(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status } = await parseResponse(response);
      expect(status).toBe(201);
      expect(mockInventoryService.createArea).toHaveBeenCalledWith({
        locationId: TEST_LOCATION_ID,
        name: 'Attic',
        type: 'storage',
        description: 'Main attic space',
        floor: '3',
      });
    });

    it('should return 404 for non-existent location', async () => {
      mockInventoryService.getLocation.mockResolvedValueOnce(null);

      const { POST } = await import('../route');
      const request = createPostRequest(`/api/locations/${NONEXISTENT_UUID}/areas`, {
        name: 'Test',
      });
      const response = await POST(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Location not found');
    });

    it('should return 403 for location owned by another user', async () => {
      const otherUserLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: OTHER_USER_ID });
      mockInventoryService.getLocation.mockResolvedValueOnce(otherUserLocation);

      const { POST } = await import('../route');
      const request = createPostRequest(`/api/locations/${TEST_LOCATION_ID}/areas`, {
        name: 'Test',
      });
      const response = await POST(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid JSON body', async () => {
      const mockLocation = createMockLocation({ id: TEST_LOCATION_ID, userId: TEST_USER_ID });
      mockInventoryService.getLocation.mockResolvedValueOnce(mockLocation);

      const request = new NextRequest(`http://localhost:3000/api/locations/${TEST_LOCATION_ID}/areas`, {
        method: 'POST',
        body: 'invalid json{',
        headers: { 'Content-Type': 'application/json' },
      });

      const { POST } = await import('../route');
      const response = await POST(request, { params: Promise.resolve({ id: TEST_LOCATION_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toBe('Invalid JSON body');
    });
  });
});
