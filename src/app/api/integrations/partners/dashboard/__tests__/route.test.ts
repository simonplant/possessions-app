/**
 * Tests for /api/integrations/partners/dashboard endpoint
 * INTEG-003: Partner dashboard - Track affiliate performance
 *
 * Covers:
 * - GET /api/integrations/partners/dashboard - Get dashboard overview
 */

import {
  createGetRequest,
  parseResponse,
  TEST_USER_ID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockIntegrationService = {
  getDashboardOverview: jest.fn(),
  getTopPartners: jest.fn(),
  getPerformanceTrends: jest.fn(),
  getOptimizationOpportunities: jest.fn(),
};

jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn(() => ({
      getIntegrationService: jest.fn(() => mockIntegrationService),
    })),
  },
}));

// Mock middleware
jest.mock('@/lib/api/middleware', () => ({
  withAuth: jest.fn((handler) => async (request: Request) => {
    return handler(request, { user: { id: TEST_USER_ID } });
  }),
  ApiError: {
    badRequest: jest.fn((msg) => ({ status: 400, message: msg })),
    internal: jest.fn((msg) => ({ status: 500, message: msg })),
  },
}));

// Mock error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
}));

// Mock validation
jest.mock('@/lib/validation', () => ({
  safeParseISO8601DateOptional: jest.fn((value: string | null) => {
    if (!value) return null;
    try {
      return { success: true, value: new Date(value) };
    } catch {
      return { success: false, error: 'Invalid date' };
    }
  }),
}));

describe('GET /api/integrations/partners/dashboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Default mock responses
    mockIntegrationService.getDashboardOverview.mockResolvedValue({
      totalClicks: 1000,
      totalConversions: 50,
      totalRevenue: 2500,
      overallConversionRate: 5,
      activePartners: 5,
      averageRevenuePerConversion: 50,
      clicksChange: 25,
      revenueChange: 10,
    });

    mockIntegrationService.getTopPartners.mockResolvedValue([
      {
        partnerId: 'p1',
        partnerName: 'Partner A',
        partnerType: 'affiliate',
        clicks: 500,
        conversions: 25,
        revenue: 1250,
        conversionRate: 5,
        revenueSharePercentage: 10,
        estimatedPayout: 125,
      },
    ]);

    mockIntegrationService.getPerformanceTrends.mockResolvedValue([
      { date: '2026-01-01', clicks: 100, conversions: 5, revenue: 250, conversionRate: 5 },
    ]);

    mockIntegrationService.getOptimizationOpportunities.mockResolvedValue([]);
  });

  it('should return dashboard overview', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest('/api/integrations/partners/dashboard');
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data.overview).toBeDefined();
    expect(data.data.overview.totalClicks).toBe(1000);
    expect(data.data.overview.totalRevenue).toBe(2500);
  });

  it('should return top partners', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest('/api/integrations/partners/dashboard?view=partners');
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data.partners).toBeDefined();
    expect(data.data.partners).toHaveLength(1);
  });

  it('should return performance trends', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest('/api/integrations/partners/dashboard?view=trends');
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data.trends).toBeDefined();
    expect(data.data.summary).toBeDefined();
  });

  it('should return optimization opportunities', async () => {
    mockIntegrationService.getOptimizationOpportunities.mockResolvedValue([
      {
        type: 'inactive',
        partnerId: 'p2',
        partnerName: 'Inactive Partner',
        message: 'No clicks',
        metric: 'clicks',
        value: 0,
        benchmark: 100,
      },
    ]);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/integrations/partners/dashboard?view=opportunities');
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data.opportunities).toBeDefined();
    expect(data.data.opportunities).toHaveLength(1);
    expect(data.data.summary.inactive).toBe(1);
  });

  it('should respect date range parameters', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest(
      '/api/integrations/partners/dashboard?startDate=2026-01-01&endDate=2026-01-31'
    );
    await GET(request);

    expect(mockIntegrationService.getDashboardOverview).toHaveBeenCalled();
  });

  it('should return full dashboard data when no view specified', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest('/api/integrations/partners/dashboard');
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data.overview).toBeDefined();
    expect(data.data.topPartners).toBeDefined();
    expect(data.data.recentTrends).toBeDefined();
    expect(data.data.alertCount).toBeDefined();
  });
});
