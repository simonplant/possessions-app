/**
 * Tests for /api/buildings/[id]/locations endpoints
 *
 * Covers:
 * - GET /api/buildings/[id]/locations - List building locations
 * - POST /api/buildings/[id]/locations - Create location
 * - Building ownership verification
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  createGetRequest,
  createPostRequest,
  createMockBuilding,
  createMockLocation,
  parseResponse,
  TEST_USER_ID,
  OTHER_USER_ID,
  TEST_BUILDING_ID,
  TEST_LOCATION_ID,
  NONEXISTENT_UUID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockInventoryService = {
  getBuilding: jest.fn(),
  getBuildingLocations: jest.fn(),
  createLocation: jest.fn(),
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

describe('/api/buildings/[id]/locations', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/buildings/[id]/locations', () => {
    it('should return all locations for building', async () => {
      const mockBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: TEST_USER_ID });
      const mockLocations = [
        createMockLocation({ id: TEST_LOCATION_ID, name: 'Living Room' }),
        createMockLocation({ id: '550e8400-e29b-41d4-a716-446655440005', name: 'Kitchen' }),
      ];
      mockInventoryService.getBuilding.mockResolvedValueOnce(mockBuilding);
      mockInventoryService.getBuildingLocations.mockResolvedValueOnce(mockLocations);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/buildings/${TEST_BUILDING_ID}/locations`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: mockLocations });
      expect(mockInventoryService.getBuildingLocations).toHaveBeenCalledWith(TEST_BUILDING_ID);
    });

    it('should return empty array when building has no locations', async () => {
      const mockBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: TEST_USER_ID });
      mockInventoryService.getBuilding.mockResolvedValueOnce(mockBuilding);
      mockInventoryService.getBuildingLocations.mockResolvedValueOnce([]);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/buildings/${TEST_BUILDING_ID}/locations`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: [] });
    });

    it('should return 404 for non-existent building', async () => {
      mockInventoryService.getBuilding.mockResolvedValueOnce(null);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/buildings/${NONEXISTENT_UUID}/locations`);
      const response = await GET(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Building not found');
    });

    it('should return 403 for building owned by another user', async () => {
      const otherUserBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: OTHER_USER_ID });
      mockInventoryService.getBuilding.mockResolvedValueOnce(otherUserBuilding);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/buildings/${TEST_BUILDING_ID}/locations`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });
  });

  describe('POST /api/buildings/[id]/locations', () => {
    it('should create location in building', async () => {
      const mockBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: TEST_USER_ID });
      const newLocation = createMockLocation({
        id: TEST_LOCATION_ID,
        buildingId: TEST_BUILDING_ID,
        name: 'Bedroom',
        type: 'room',
      });
      mockInventoryService.getBuilding.mockResolvedValueOnce(mockBuilding);
      mockInventoryService.createLocation.mockResolvedValueOnce(newLocation);

      const { POST } = await import('../route');
      const request = createPostRequest(`/api/buildings/${TEST_BUILDING_ID}/locations`, {
        name: 'Bedroom',
        type: 'room',
      });
      const response = await POST(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(201);
      expect(data).toEqual({ data: newLocation });
      expect(mockInventoryService.createLocation).toHaveBeenCalledWith({
        buildingId: TEST_BUILDING_ID,
        name: 'Bedroom',
        type: 'room',
        description: undefined,
        floor: undefined,
      });
    });

    it('should create location with all fields', async () => {
      const mockBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: TEST_USER_ID });
      const newLocation = createMockLocation({
        id: TEST_LOCATION_ID,
        name: 'Attic',
        type: 'storage',
        description: 'Main attic space',
        floor: '3',
      });
      mockInventoryService.getBuilding.mockResolvedValueOnce(mockBuilding);
      mockInventoryService.createLocation.mockResolvedValueOnce(newLocation);

      const { POST } = await import('../route');
      const request = createPostRequest(`/api/buildings/${TEST_BUILDING_ID}/locations`, {
        name: 'Attic',
        type: 'storage',
        description: 'Main attic space',
        floor: '3',
      });
      const response = await POST(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status } = await parseResponse(response);
      expect(status).toBe(201);
      expect(mockInventoryService.createLocation).toHaveBeenCalledWith({
        buildingId: TEST_BUILDING_ID,
        name: 'Attic',
        type: 'storage',
        description: 'Main attic space',
        floor: '3',
      });
    });

    it('should return 404 for non-existent building', async () => {
      mockInventoryService.getBuilding.mockResolvedValueOnce(null);

      const { POST } = await import('../route');
      const request = createPostRequest(`/api/buildings/${NONEXISTENT_UUID}/locations`, {
        name: 'Test',
      });
      const response = await POST(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Building not found');
    });

    it('should return 403 for building owned by another user', async () => {
      const otherUserBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: OTHER_USER_ID });
      mockInventoryService.getBuilding.mockResolvedValueOnce(otherUserBuilding);

      const { POST } = await import('../route');
      const request = createPostRequest(`/api/buildings/${TEST_BUILDING_ID}/locations`, {
        name: 'Test',
      });
      const response = await POST(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid JSON body', async () => {
      const mockBuilding = createMockBuilding({ id: TEST_BUILDING_ID, userId: TEST_USER_ID });
      mockInventoryService.getBuilding.mockResolvedValueOnce(mockBuilding);

      const request = new NextRequest(`http://localhost:3000/api/buildings/${TEST_BUILDING_ID}/locations`, {
        method: 'POST',
        body: 'invalid json{',
        headers: { 'Content-Type': 'application/json' },
      });

      const { POST } = await import('../route');
      const response = await POST(request, { params: Promise.resolve({ id: TEST_BUILDING_ID }) });

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toBe('Invalid JSON body');
    });
  });
});
