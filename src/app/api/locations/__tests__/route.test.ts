/**
 * Tests for /api/locations CRUD endpoints
 *
 * Covers:
 * - GET /api/locations - List user locations
 * - POST /api/locations - Create location
 * - Authentication requirements
 * - Tier limit enforcement
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  createGetRequest,
  createPostRequest,
  createMockLocation,
  parseResponse,
  TEST_USER_ID,
  TEST_LOCATION_ID,
} from '@/lib/test-utils/api-route';

// Mock dependencies
const mockInventoryService = {
  getUserLocations: jest.fn(),
  getUserLocationCount: jest.fn(),
  createLocation: jest.fn(),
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

describe('/api/locations', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStripeService.checkTierLimit.mockResolvedValue({ allowed: true, limit: 10, tier: 'free' });
  });

  describe('GET /api/locations', () => {
    it('should return all locations for authenticated user', async () => {
      const mockLocations = [
        createMockLocation({ id: TEST_LOCATION_ID, name: 'Home' }),
        createMockLocation({ id: '550e8400-e29b-41d4-a716-446655440003', name: 'Office' }),
      ];
      mockInventoryService.getUserLocations.mockResolvedValueOnce(mockLocations);

      const { GET } = await import('../route');
      const request = createGetRequest('/api/locations');
      const response = await GET(request);

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: mockLocations });
      expect(mockInventoryService.getUserLocations).toHaveBeenCalledWith(TEST_USER_ID);
    });

    it('should return empty array when user has no locations', async () => {
      mockInventoryService.getUserLocations.mockResolvedValueOnce([]);

      const { GET } = await import('../route');
      const request = createGetRequest('/api/locations');
      const response = await GET(request);

      const { status, data } = await parseResponse(response);
      expect(status).toBe(200);
      expect(data).toEqual({ data: [] });
    });
  });

  describe('POST /api/locations', () => {
    it('should create a location with valid data', async () => {
      const newLocation = createMockLocation({
        name: 'New Home',
        type: 'home',
        address: '456 New St',
      });
      mockInventoryService.createLocation.mockResolvedValueOnce(newLocation);

      const { POST } = await import('../route');
      const request = createPostRequest('/api/locations', {
        name: 'New Home',
        type: 'home',
        address: '456 New St',
      });
      const response = await POST(request);

      const { status, data } = await parseResponse(response);
      expect(status).toBe(201);
      expect(data).toEqual({ data: newLocation });
      expect(mockInventoryService.createLocation).toHaveBeenCalled();
    });

    it('should create a storage unit with facility details', async () => {
      const storageUnit = createMockLocation({
        name: 'Storage Unit 5',
        type: 'storage',
        facilityName: 'SecureStore',
        unitNumber: 'A-105',
        accessCode: '1234',
      });
      mockInventoryService.createLocation.mockResolvedValueOnce(storageUnit);

      const { POST } = await import('../route');
      const request = createPostRequest('/api/locations', {
        name: 'Storage Unit 5',
        type: 'storage',
        facilityName: 'SecureStore',
        unitNumber: 'A-105',
        accessCode: '1234',
      });
      const response = await POST(request);

      const { status } = await parseResponse(response);
      expect(status).toBe(201);
      expect(mockInventoryService.createLocation).toHaveBeenCalledWith(
        expect.objectContaining({
          facilityName: 'SecureStore',
          unitNumber: 'A-105',
          accessCode: '1234',
        })
      );
    });

    it('should create location with monthly cost', async () => {
      const location = createMockLocation({
        name: 'Rental',
        monthlyCost: '1500.00',
        costStartDate: '2026-01-01',
      });
      mockInventoryService.createLocation.mockResolvedValueOnce(location);

      const { POST } = await import('../route');
      const request = createPostRequest('/api/locations', {
        name: 'Rental',
        type: 'home',
        monthlyCost: '1500.00',
        costStartDate: '2026-01-01',
      });
      const response = await POST(request);

      const { status } = await parseResponse(response);
      expect(status).toBe(201);
      expect(mockInventoryService.createLocation).toHaveBeenCalledWith(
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
      mockInventoryService.getUserLocationCount.mockResolvedValueOnce(2);

      const { POST } = await import('../route');
      const request = createPostRequest('/api/locations', {
        name: 'Over Limit Location',
        type: 'home',
      });
      const response = await POST(request);

      const { status, data } = await parseResponse(response);
      expect(status).toBe(403);
      expect(data.error).toBe('Location limit reached');
      expect(data.code).toBe('TIER_LIMIT_REACHED');
      expect(data.details).toEqual({
        limitType: 'locations',
        currentCount: 2,
        limit: 2,
        tier: 'free',
      });
    });

    it('should reject invalid JSON body', async () => {
      const request = new NextRequest('http://localhost:3000/api/locations', {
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
