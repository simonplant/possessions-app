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

// Mock service factory
jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn(() => ({
      getInventoryService: jest.fn(() => mockInventoryService),
      getValuationService: jest.fn(() => mockValuationService),
    })),
  },
}));

const mockInventoryService = {
  getItem: jest.fn(),
};

const mockValuationService = {
  getValuationHistory: jest.fn(),
  getDepreciationRate: jest.fn(),
  recordValuation: jest.fn(),
  getValueTrends: jest.fn(),
  getTotalPortfolioValue: jest.fn(),
  getTopAppreciating: jest.fn(),
  getTopDepreciating: jest.fn(),
};

import { auth } from '@/lib/auth/config';
import { GET, POST } from '@/app/api/items/[id]/valuations/route';
import { GET as getTrends } from '@/app/api/valuations/trends/route';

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
      const data = await response.json();
      expect(data.error).toBe('Unauthorized');
    });

    it('should return 404 when item not found', async () => {
      mockInventoryService.getItem.mockResolvedValue(null);

      const request = new NextRequest('http://localhost/api/items/test-id/valuations');
      const response = await GET(request, { params: Promise.resolve({ id: mockItemId }) });

      expect(response.status).toBe(404);
    });

    it('should return 404 when item belongs to different user', async () => {
      mockInventoryService.getItem.mockResolvedValue({
        id: mockItemId,
        userId: 'different-user',
      });

      const request = new NextRequest('http://localhost/api/items/test-id/valuations');
      const response = await GET(request, { params: Promise.resolve({ id: mockItemId }) });

      expect(response.status).toBe(404);
    });

    it('should return valuations and depreciation data', async () => {
      mockInventoryService.getItem.mockResolvedValue({
        id: mockItemId,
        userId: mockUserId,
        currentValue: '1500.00',
      });
      mockValuationService.getValuationHistory.mockResolvedValue([
        { id: 'val-1', value: '1500.00', valuationType: 'manual' },
        { id: 'val-2', value: '1000.00', valuationType: 'purchase' },
      ]);
      mockValuationService.getDepreciationRate.mockResolvedValue({
        rate: 0.5,
        trend: 'appreciating',
        dataPoints: 2,
      });

      const request = new NextRequest('http://localhost/api/items/test-id/valuations');
      const response = await GET(request, { params: Promise.resolve({ id: mockItemId }) });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.valuations).toHaveLength(2);
      expect(data.depreciation.trend).toBe('appreciating');
      expect(data.currentValue).toBe('1500.00');
    });
  });

  describe('POST /api/items/[id]/valuations', () => {
    it('should return 401 when not authenticated', async () => {
      (auth as jest.Mock).mockResolvedValue(null);

      const request = new NextRequest('http://localhost/api/items/test-id/valuations', {
        method: 'POST',
        body: JSON.stringify({ value: 1500, valuationType: 'manual' }),
      });
      const response = await POST(request, { params: Promise.resolve({ id: mockItemId }) });

      expect(response.status).toBe(401);
    });

    it('should return 400 when missing required fields', async () => {
      mockInventoryService.getItem.mockResolvedValue({
        id: mockItemId,
        userId: mockUserId,
      });

      const request = new NextRequest('http://localhost/api/items/test-id/valuations', {
        method: 'POST',
        body: JSON.stringify({ value: 1500 }), // Missing valuationType
      });
      const response = await POST(request, { params: Promise.resolve({ id: mockItemId }) });

      expect(response.status).toBe(400);
      const data = await response.json();
      expect(data.error).toContain('valuationType');
    });

    it('should create valuation successfully', async () => {
      mockInventoryService.getItem.mockResolvedValue({
        id: mockItemId,
        userId: mockUserId,
      });
      mockValuationService.recordValuation.mockResolvedValue({
        id: 'new-valuation-id',
        itemId: mockItemId,
        value: '1500.00',
        valuationType: 'manual',
      });

      const request = new NextRequest('http://localhost/api/items/test-id/valuations', {
        method: 'POST',
        body: JSON.stringify({
          value: 1500,
          valuationType: 'manual',
          source: 'User estimate',
        }),
      });
      const response = await POST(request, { params: Promise.resolve({ id: mockItemId }) });

      expect(response.status).toBe(201);
      const data = await response.json();
      expect(data.valuation.value).toBe('1500.00');

      expect(mockValuationService.recordValuation).toHaveBeenCalledWith({
        itemId: mockItemId,
        value: 1500,
        valuationType: 'manual',
        source: 'User estimate',
        confidence: undefined,
        notes: undefined,
        evidenceUrl: undefined,
        valuedAt: undefined,
      });
    });
  });

  describe('GET /api/valuations/trends', () => {
    it('should return 401 when not authenticated', async () => {
      (auth as jest.Mock).mockResolvedValue(null);

      const request = new NextRequest('http://localhost/api/valuations/trends');
      const response = await getTrends(request);

      expect(response.status).toBe(401);
    });

    it('should return portfolio trends', async () => {
      mockValuationService.getValueTrends.mockResolvedValue({
        currentTotal: 10000,
        previousTotal: 8000,
        change: 2000,
        changePercent: 25,
        byCategory: { Electronics: { current: 5000, previous: 4000 } },
        timeline: [{ date: '2024-01', value: 8000 }],
      });
      mockValuationService.getTotalPortfolioValue.mockResolvedValue({
        total: 10000,
        itemCount: 5,
        averageValue: 2000,
        highestValue: { item: { name: 'Watch' }, value: 5000 },
      });
      mockValuationService.getTopAppreciating.mockResolvedValue([]);
      mockValuationService.getTopDepreciating.mockResolvedValue([]);

      const request = new NextRequest('http://localhost/api/valuations/trends?months=12');
      const response = await getTrends(request);

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.trends.currentTotal).toBe(10000);
      expect(data.portfolio.itemCount).toBe(5);
      expect(mockValuationService.getValueTrends).toHaveBeenCalledWith(mockUserId, { months: 12 });
    });

    it('should use default months when not specified', async () => {
      mockValuationService.getValueTrends.mockResolvedValue({
        currentTotal: 0,
        previousTotal: 0,
        change: 0,
        changePercent: 0,
        byCategory: {},
        timeline: [],
      });
      mockValuationService.getTotalPortfolioValue.mockResolvedValue({
        total: 0,
        itemCount: 0,
        averageValue: 0,
        highestValue: null,
      });
      mockValuationService.getTopAppreciating.mockResolvedValue([]);
      mockValuationService.getTopDepreciating.mockResolvedValue([]);

      const request = new NextRequest('http://localhost/api/valuations/trends');
      await getTrends(request);

      expect(mockValuationService.getValueTrends).toHaveBeenCalledWith(mockUserId, { months: 12 });
    });
  });
});
