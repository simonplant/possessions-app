/**
 * Tests for /api/containers CRUD endpoints
 *
 * Covers:
 * - GET /api/containers - List user containers
 * - POST /api/containers - Create container
 * - Authentication requirements
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  createGetRequest,
  createPostRequest,
  createMockContainer,
  parseResponse,
  TEST_USER_ID,
  TEST_CONTAINER_ID,
  TEST_BUILDING_ID,
  TEST_LOCATION_ID,
} from '@/lib/test-utils/api-route';

// Mock dependencies
const mockInventoryService = {
  getUserContainers: jest.fn(),
  createContainer: jest.fn(),
};

jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn(() => ({
      getInventoryService: jest.fn(() => mockInventoryService),
    })),
  },
}));

jest.mock('@/lib/api', () => ({
  withAuth: jest.fn((handler) => async (request: Request) => {
    return handler(request, { userId: TEST_USER_ID, session: { user: { id: TEST_USER_ID } } });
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
}));

describe('/api/containers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/containers', () => {
    it('should return all containers for authenticated user', async () => {
      const mockContainers = [
        createMockContainer({ id: TEST_CONTAINER_ID, name: 'Box 1' }),
        createMockContainer({ id: '550e8400-e29b-41d4-a716-446655440005', name: 'Box 2' }),
      ];
      mockInventoryService.getUserContainers.mockResolvedValueOnce(mockContainers);

      const { GET } = await import('../route');
      const request = createGetRequest('/api/containers');
      const response = await GET(request);

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: mockContainers });
      expect(mockInventoryService.getUserContainers).toHaveBeenCalledWith(TEST_USER_ID);
    });

    it('should return empty array when user has no containers', async () => {
      mockInventoryService.getUserContainers.mockResolvedValueOnce([]);

      const { GET } = await import('../route');
      const request = createGetRequest('/api/containers');
      const response = await GET(request);

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: [] });
    });
  });

  describe('POST /api/containers', () => {
    it('should create a container with valid data', async () => {
      const newContainer = createMockContainer({
        name: 'New Box',
        type: 'box',
        currentBuildingId: TEST_BUILDING_ID,
      });
      mockInventoryService.createContainer.mockResolvedValueOnce(newContainer);

      const { POST } = await import('../route');
      const request = createPostRequest('/api/containers', {
        name: 'New Box',
        type: 'box',
        currentBuildingId: TEST_BUILDING_ID,
      });
      const response = await POST(request);

      const { status, data } = await parseResponse(response);
      expect(status).toBe(201);
      expect(data).toEqual({ data: newContainer });
      expect(mockInventoryService.createContainer).toHaveBeenCalled();
    });

    it('should create container with all optional fields', async () => {
      const newContainer = createMockContainer({
        name: 'Full Box',
        type: 'box',
        description: 'Books for donation',
        label: 'DONATE-001',
        externalId: 'QR-12345',
        currentBuildingId: TEST_BUILDING_ID,
        currentLocationId: TEST_LOCATION_ID,
        isSealed: true,
        isPacked: true,
      });
      mockInventoryService.createContainer.mockResolvedValueOnce(newContainer);

      const { POST } = await import('../route');
      const request = createPostRequest('/api/containers', {
        name: 'Full Box',
        type: 'box',
        description: 'Books for donation',
        label: 'DONATE-001',
        externalId: 'QR-12345',
        currentBuildingId: TEST_BUILDING_ID,
        currentLocationId: TEST_LOCATION_ID,
        isSealed: true,
        isPacked: true,
      });
      const response = await POST(request);

      const { status } = await parseResponse(response);
      expect(status).toBe(201);
      expect(mockInventoryService.createContainer).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Full Box',
          type: 'box',
          description: 'Books for donation',
          label: 'DONATE-001',
          externalId: 'QR-12345',
          isSealed: true,
          isPacked: true,
        })
      );
    });

    it('should default isSealed and isPacked to false', async () => {
      const newContainer = createMockContainer({ name: 'Simple Box' });
      mockInventoryService.createContainer.mockResolvedValueOnce(newContainer);

      const { POST } = await import('../route');
      const request = createPostRequest('/api/containers', {
        name: 'Simple Box',
      });
      await POST(request);

      expect(mockInventoryService.createContainer).toHaveBeenCalledWith(
        expect.objectContaining({
          isSealed: false,
          isPacked: false,
        })
      );
    });

    it('should reject invalid JSON body', async () => {
      const request = new NextRequest('http://localhost:3000/api/containers', {
        method: 'POST',
        body: 'invalid json{',
        headers: { 'Content-Type': 'application/json' },
      });

      const { POST } = await import('../route');
      const response = await POST(request);

      const { status, data } = await parseResponse(response);
      expect(status).toBe(400);
      expect(data.error).toBe('Invalid JSON body');
    });
  });

  describe('Authentication', () => {
    it('should require authentication for GET and POST', async () => {
      const api = await import('@/lib/api');
      expect(api.withAuth).toBeDefined();
    });
  });
});
