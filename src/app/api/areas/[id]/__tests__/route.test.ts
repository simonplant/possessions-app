/**
 * Tests for /api/areas/[id] endpoints
 *
 * Covers:
 * - GET /api/areas/[id] - Get single area
 * - PUT /api/areas/[id] - Update area
 * - DELETE /api/areas/[id] - Delete area
 * - UUID validation
 * - Ownership verification via location
 */

import { NextResponse } from 'next/server';
import {
  createGetRequest,
  createPutRequest,
  createDeleteRequest,
  createMockArea,
  parseResponse,
  TEST_USER_ID,
  OTHER_USER_ID,
  TEST_AREA_ID,
  TEST_LOCATION_ID,
  INVALID_UUID,
  NONEXISTENT_UUID,
} from '@/lib/test-utils/api-route';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ApiResponse = any; // Simplify type checking for test files

// Mock services
const mockInventoryService = {
  getArea: jest.fn(),
  updateArea: jest.fn(),
  deleteArea: jest.fn(),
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

describe('/api/areas/[id]', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/areas/[id]', () => {
    it('should return area for owner', async () => {
      const mockArea = createMockArea({
        id: TEST_AREA_ID,
        locationId: TEST_LOCATION_ID,
        location: { id: TEST_LOCATION_ID, userId: TEST_USER_ID },
      });
      mockInventoryService.getArea.mockResolvedValueOnce(mockArea);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/areas/${TEST_AREA_ID}`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_AREA_ID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: mockArea });
    });

    it('should return 404 for non-existent area', async () => {
      mockInventoryService.getArea.mockResolvedValueOnce(null);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/areas/${NONEXISTENT_UUID}`);
      const response = await GET(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Area not found');
    });

    it('should return 403 for area in location owned by another user', async () => {
      const otherUserArea = createMockArea({
        id: TEST_AREA_ID,
        location: { id: TEST_LOCATION_ID, userId: OTHER_USER_ID },
      });
      mockInventoryService.getArea.mockResolvedValueOnce(otherUserArea);

      const { GET } = await import('../route');
      const request = createGetRequest(`/api/areas/${TEST_AREA_ID}`);
      const response = await GET(request, { params: Promise.resolve({ id: TEST_AREA_ID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid UUID', async () => {
      const { GET } = await import('../route');
      const request = createGetRequest(`/api/areas/${INVALID_UUID}`);
      const response = await GET(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });
  });

  describe('PUT /api/areas/[id]', () => {
    it('should update area for owner', async () => {
      const existingArea = createMockArea({
        id: TEST_AREA_ID,
        location: { id: TEST_LOCATION_ID, userId: TEST_USER_ID },
      });
      const updatedArea = { ...existingArea, name: 'Updated Room' };
      mockInventoryService.getArea.mockResolvedValueOnce(existingArea);
      mockInventoryService.updateArea.mockResolvedValueOnce(updatedArea);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/areas/${TEST_AREA_ID}`, { name: 'Updated Room' });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_AREA_ID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(200);
      expect(data.data.name).toBe('Updated Room');
    });

    it('should update area with all fields', async () => {
      const existingArea = createMockArea({
        id: TEST_AREA_ID,
        location: { id: TEST_LOCATION_ID, userId: TEST_USER_ID },
      });
      const updatedArea = {
        ...existingArea,
        name: 'Master Bedroom',
        type: 'bedroom',
        description: 'Main bedroom on second floor',
        floor: '2',
      };
      mockInventoryService.getArea.mockResolvedValueOnce(existingArea);
      mockInventoryService.updateArea.mockResolvedValueOnce(updatedArea);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/areas/${TEST_AREA_ID}`, {
        name: 'Master Bedroom',
        type: 'bedroom',
        description: 'Main bedroom on second floor',
        floor: '2',
      });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_AREA_ID }) });

      const { status } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(200);
      expect(mockInventoryService.updateArea).toHaveBeenCalledWith(
        TEST_AREA_ID,
        {
          name: 'Master Bedroom',
          type: 'bedroom',
          description: 'Main bedroom on second floor',
          floor: '2',
        }
      );
    });

    it('should return 404 for non-existent area', async () => {
      mockInventoryService.getArea.mockResolvedValueOnce(null);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/areas/${NONEXISTENT_UUID}`, { name: 'Test' });
      const response = await PUT(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Area not found');
    });

    it('should return 403 for area in location owned by another user', async () => {
      const otherUserArea = createMockArea({
        id: TEST_AREA_ID,
        location: { id: TEST_LOCATION_ID, userId: OTHER_USER_ID },
      });
      mockInventoryService.getArea.mockResolvedValueOnce(otherUserArea);

      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/areas/${TEST_AREA_ID}`, { name: 'Test' });
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_AREA_ID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid UUID', async () => {
      const { PUT } = await import('../route');
      const request = createPutRequest(`/api/areas/${INVALID_UUID}`, { name: 'Test' });
      const response = await PUT(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });

    it('should return 400 for invalid JSON body', async () => {
      const existingArea = createMockArea({
        id: TEST_AREA_ID,
        location: { id: TEST_LOCATION_ID, userId: TEST_USER_ID },
      });
      mockInventoryService.getArea.mockResolvedValueOnce(existingArea);

      const { NextRequest } = await import('next/server');
      const request = new NextRequest(`http://localhost:3000/api/areas/${TEST_AREA_ID}`, {
        method: 'PUT',
        body: 'invalid json{',
        headers: { 'Content-Type': 'application/json' },
      });

      const { PUT } = await import('../route');
      const response = await PUT(request, { params: Promise.resolve({ id: TEST_AREA_ID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(400);
      expect(data.error).toBe('Invalid JSON body');
    });
  });

  describe('DELETE /api/areas/[id]', () => {
    it('should delete area for owner', async () => {
      const mockArea = createMockArea({
        id: TEST_AREA_ID,
        location: { id: TEST_LOCATION_ID, userId: TEST_USER_ID },
      });
      mockInventoryService.getArea.mockResolvedValueOnce(mockArea);
      mockInventoryService.deleteArea.mockResolvedValueOnce(undefined);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/areas/${TEST_AREA_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_AREA_ID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(200);
      expect(data.message).toBe('Area deleted successfully');
    });

    it('should return 404 for non-existent area', async () => {
      mockInventoryService.getArea.mockResolvedValueOnce(null);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/areas/${NONEXISTENT_UUID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: NONEXISTENT_UUID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(404);
      expect(data.error).toBe('Area not found');
    });

    it('should return 403 for area in location owned by another user', async () => {
      const otherUserArea = createMockArea({
        id: TEST_AREA_ID,
        location: { id: TEST_LOCATION_ID, userId: OTHER_USER_ID },
      });
      mockInventoryService.getArea.mockResolvedValueOnce(otherUserArea);

      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/areas/${TEST_AREA_ID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: TEST_AREA_ID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Forbidden');
    });

    it('should return 400 for invalid UUID', async () => {
      const { DELETE } = await import('../route');
      const request = createDeleteRequest(`/api/areas/${INVALID_UUID}`);
      const response = await DELETE(request, { params: Promise.resolve({ id: INVALID_UUID }) });

      const { status, data } = await parseResponse<ApiResponse>(response);
      expect(status).toBe(400);
      expect(data.error).toContain('Invalid id');
    });
  });
});
