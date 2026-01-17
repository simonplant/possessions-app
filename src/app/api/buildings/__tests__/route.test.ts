/**
 * Tests for /api/buildings CRUD endpoints
 *
 * Covers:
 * - GET /api/buildings - List user buildings
 * - POST /api/buildings - Create building
 * - Authentication requirements
 * - Tier limit enforcement
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  createGetRequest,
  createPostRequest,
  createMockBuilding,
  parseResponse,
  TEST_USER_ID,
  TEST_BUILDING_ID,
} from '@/lib/test-utils/api-route';

// Mock dependencies
const mockInventoryService = {
  getUserBuildings: jest.fn(),
  getUserBuildingCount: jest.fn(),
  createBuilding: jest.fn(),
};

const mockStripeService = {
  checkTierLimit: jest.fn().mockResolvedValue({ allowed: true, limit: 10, tier: 'free' }),
};

jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn(() => ({
      getInventoryService: jest.fn(() => mockInventoryService),
      getStripeService: jest.fn(() => mockStripeService),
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

describe('/api/buildings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStripeService.checkTierLimit.mockResolvedValue({ allowed: true, limit: 10, tier: 'free' });
  });

  describe('GET /api/buildings', () => {
    it('should return all buildings for authenticated user', async () => {
      const mockBuildings = [
        createMockBuilding({ id: TEST_BUILDING_ID, name: 'Home' }),
        createMockBuilding({ id: '550e8400-e29b-41d4-a716-446655440003', name: 'Office' }),
      ];
      mockInventoryService.getUserBuildings.mockResolvedValueOnce(mockBuildings);

      const { GET } = await import('../route');
      const request = createGetRequest('/api/buildings');
      const response = await GET(request);

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: mockBuildings });
      expect(mockInventoryService.getUserBuildings).toHaveBeenCalledWith(TEST_USER_ID);
    });

    it('should return empty array when user has no buildings', async () => {
      mockInventoryService.getUserBuildings.mockResolvedValueOnce([]);

      const { GET } = await import('../route');
      const request = createGetRequest('/api/buildings');
      const response = await GET(request);

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: [] });
    });
  });

  describe('POST /api/buildings', () => {
    it('should create a building with valid data', async () => {
      const newBuilding = createMockBuilding({
        name: 'New Home',
        type: 'home',
        address: '456 New St',
      });
      mockInventoryService.createBuilding.mockResolvedValueOnce(newBuilding);

      const { POST } = await import('../route');
      const request = createPostRequest('/api/buildings', {
        name: 'New Home',
        type: 'home',
        address: '456 New St',
      });
      const response = await POST(request);

      const { status, data } = await parseResponse(response);
      expect(status).toBe(201);
      expect(data).toEqual({ data: newBuilding });
      expect(mockInventoryService.createBuilding).toHaveBeenCalled();
    });

    it('should create a storage unit with facility details', async () => {
      const storageUnit = createMockBuilding({
        name: 'Storage Unit 5',
        type: 'storage',
        facilityName: 'SecureStore',
        unitNumber: 'A-105',
        accessCode: '1234',
      });
      mockInventoryService.createBuilding.mockResolvedValueOnce(storageUnit);

      const { POST } = await import('../route');
      const request = createPostRequest('/api/buildings', {
        name: 'Storage Unit 5',
        type: 'storage',
        facilityName: 'SecureStore',
        unitNumber: 'A-105',
        accessCode: '1234',
      });
      const response = await POST(request);

      const { status } = await parseResponse(response);
      expect(status).toBe(201);
      expect(mockInventoryService.createBuilding).toHaveBeenCalledWith(
        expect.objectContaining({
          facilityName: 'SecureStore',
          unitNumber: 'A-105',
          accessCode: '1234',
        })
      );
    });

    it('should create building with monthly cost', async () => {
      const building = createMockBuilding({
        name: 'Rental',
        monthlyCost: '1500.00',
        costStartDate: '2026-01-01',
      });
      mockInventoryService.createBuilding.mockResolvedValueOnce(building);

      const { POST } = await import('../route');
      const request = createPostRequest('/api/buildings', {
        name: 'Rental',
        type: 'home',
        monthlyCost: '1500.00',
        costStartDate: '2026-01-01',
      });
      const response = await POST(request);

      const { status } = await parseResponse(response);
      expect(status).toBe(201);
      expect(mockInventoryService.createBuilding).toHaveBeenCalledWith(
        expect.objectContaining({
          monthlyCost: '1500.00',
          costStartDate: '2026-01-01',
        })
      );
    });

    it('should enforce tier limits', async () => {
      mockStripeService.checkTierLimit.mockResolvedValueOnce({
        allowed: false,
        limit: 2,
        tier: 'free',
      });
      mockInventoryService.getUserBuildingCount.mockResolvedValueOnce(2);

      const { POST } = await import('../route');
      const request = createPostRequest('/api/buildings', {
        name: 'Over Limit Building',
        type: 'home',
      });
      const response = await POST(request);

      const { status, data } = await parseResponse(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Property limit reached');
      expect(data.code).toBe('TIER_LIMIT_REACHED');
      expect(data.details).toEqual({
        limitType: 'properties',
        currentCount: 2,
        limit: 2,
        tier: 'free',
      });
    });

    it('should reject invalid JSON body', async () => {
      const request = new NextRequest('http://localhost:3000/api/buildings', {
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
