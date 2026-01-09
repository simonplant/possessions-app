/**
 * Valuations API Route Unit Tests
 *
 * Tests API routes with mocked services and authentication.
 */

import { NextRequest } from 'next/server';

// Mock auth
jest.mock('@/lib/auth/config', () => ({
  auth: jest.fn(),
}));

// Mock service factory - must return the mock inline to avoid hoisting issues
jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn().mockReturnValue({
      getInventoryService: jest.fn().mockReturnValue({
        getItem: jest.fn(),
      }),
      getValuationService: jest.fn().mockReturnValue({
        getValuationHistory: jest.fn(),
        getDepreciationRate: jest.fn(),
        recordValuation: jest.fn(),
        getValueTrends: jest.fn(),
        getTotalPortfolioValue: jest.fn(),
        getTopAppreciating: jest.fn(),
        getTopDepreciating: jest.fn(),
      }),
    }),
  },
}));

import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { GET, POST } from '@/app/api/items/[id]/valuations/route';
import { GET as getTrends } from '@/app/api/valuations/trends/route';

// Get references to the mocked services after import
const mockedServiceFactory = jest.mocked(ServiceFactory);
const getMockedInventoryService = () => mockedServiceFactory.getInstance().getInventoryService();
const getMockedValuationService = () => mockedServiceFactory.getInstance().getValuationService();

describe('Valuations API', () => {
  const mockUserId = 'test-user-123';
  const mockItemId = 'test-item-456';

  beforeEach(() => {
    jest.clearAllMocks();
    (auth as jest.Mock).mockResolvedValue({
      user: { id: mockUserId },
    });
  });

  describe('GET /api/items/[id]/valuations', () => {
    it('should return 401 when not authenticated', async () => {
      (auth as jest.Mock).mockResolvedValue(null);

      const request = new NextRequest('http://localhost/api/items/test-id/valuations');
      const response = await GET(request, { params: Promise.resolve({ id: mockItemId }) });

      expect(response.status).toBe(401);
    });

    it('should return 404 when item not found', async () => {
      (getMockedInventoryService().getItem as jest.Mock).mockResolvedValue(null);

      const request = new NextRequest('http://localhost/api/items/test-id/valuations');
      const response = await GET(request, { params: Promise.resolve({ id: mockItemId }) });

      expect(response.status).toBe(404);
    });

    it('should return 404 when item belongs to different user (security)', async () => {
      (getMockedInventoryService().getItem as jest.Mock).mockResolvedValue({
        id: mockItemId,
        userId: 'different-user',
      });

      const request = new NextRequest('http://localhost/api/items/test-id/valuations');
      const response = await GET(request, { params: Promise.resolve({ id: mockItemId }) });

      // Returns 404 instead of 403 to avoid leaking existence of resources
      expect(response.status).toBe(404);
    });

    it('should return valuation history', async () => {
      (getMockedInventoryService().getItem as jest.Mock).mockResolvedValue({
        id: mockItemId,
        userId: mockUserId,
        name: 'Test Item',
      });
      (getMockedValuationService().getValuationHistory as jest.Mock).mockResolvedValue([
        { id: 'val-1', value: '100.00', valuedAt: '2024-01-01' },
        { id: 'val-2', value: '110.00', valuedAt: '2024-06-01' },
      ]);
      (getMockedValuationService().getDepreciationRate as jest.Mock).mockResolvedValue({
        rate: -0.05,
        period: 'yearly',
      });

      const request = new NextRequest('http://localhost/api/items/test-id/valuations');
      const response = await GET(request, { params: Promise.resolve({ id: mockItemId }) });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.valuations).toHaveLength(2);
      expect(data.depreciation.rate).toBe(-0.05);
    });
  });

  describe('POST /api/items/[id]/valuations', () => {
    it('should return 400 when value is missing', async () => {
      (getMockedInventoryService().getItem as jest.Mock).mockResolvedValue({
        id: mockItemId,
        userId: mockUserId,
      });

      const request = new NextRequest('http://localhost/api/items/test-id/valuations', {
        method: 'POST',
        body: JSON.stringify({ source: 'manual' }),
      });
      const response = await POST(request, { params: Promise.resolve({ id: mockItemId }) });

      expect(response.status).toBe(400);
    });

    it('should record new valuation', async () => {
      (getMockedInventoryService().getItem as jest.Mock).mockResolvedValue({
        id: mockItemId,
        userId: mockUserId,
      });
      (getMockedValuationService().recordValuation as jest.Mock).mockResolvedValue({
        id: 'new-val-id',
        itemId: mockItemId,
        value: '150.00',
        valuationType: 'manual',
        valuedAt: '2024-01-15',
      });

      const request = new NextRequest('http://localhost/api/items/test-id/valuations', {
        method: 'POST',
        body: JSON.stringify({
          value: '150.00',
          valuationType: 'manual',
          source: 'user_estimate',
          notes: 'Annual review',
        }),
      });
      const response = await POST(request, { params: Promise.resolve({ id: mockItemId }) });

      expect(response.status).toBe(201);
      const data = await response.json();
      expect(data.valuation.value).toBe('150.00');
    });
  });

  describe('GET /api/valuations/trends', () => {
    it('should return 401 when not authenticated', async () => {
      (auth as jest.Mock).mockResolvedValue(null);

      const request = new NextRequest('http://localhost/api/valuations/trends');
      const response = await getTrends(request);

      expect(response.status).toBe(401);
    });

    it('should return value trends', async () => {
      (getMockedValuationService().getValueTrends as jest.Mock).mockResolvedValue({
        totalChange: 500,
        percentChange: 5.2,
        periodStart: '2024-01-01',
        periodEnd: '2024-12-31',
      });
      (getMockedValuationService().getTotalPortfolioValue as jest.Mock).mockResolvedValue({
        total: 10500,
        byCategory: { Electronics: 5000, Jewelry: 5500 },
      });
      (getMockedValuationService().getTopAppreciating as jest.Mock).mockResolvedValue([
        { id: 'item-1', name: 'Watch', changePercent: 15 },
      ]);
      (getMockedValuationService().getTopDepreciating as jest.Mock).mockResolvedValue([
        { id: 'item-2', name: 'Laptop', changePercent: -20 },
      ]);

      const request = new NextRequest('http://localhost/api/valuations/trends');
      const response = await getTrends(request);

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.trends.totalChange).toBe(500);
      expect(data.portfolio.total).toBe(10500);
      expect(data.topAppreciating).toHaveLength(1);
      expect(data.topDepreciating).toHaveLength(1);
    });

    it('should pass months parameter', async () => {
      (getMockedValuationService().getValueTrends as jest.Mock).mockResolvedValue({});
      (getMockedValuationService().getTotalPortfolioValue as jest.Mock).mockResolvedValue({});
      (getMockedValuationService().getTopAppreciating as jest.Mock).mockResolvedValue([]);
      (getMockedValuationService().getTopDepreciating as jest.Mock).mockResolvedValue([]);

      const request = new NextRequest('http://localhost/api/valuations/trends?months=6');
      await getTrends(request);

      expect(getMockedValuationService().getValueTrends).toHaveBeenCalledWith(mockUserId, {
        months: 6,
      });
    });
  });
});
