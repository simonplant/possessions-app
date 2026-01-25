/**
 * Tests for /api/integrations/analytics/export endpoint
 * INTEG-003: Partner dashboard - Export reports for business review
 *
 * Covers:
 * - GET /api/integrations/analytics/export - Export analytics to CSV
 */

import {
  createGetRequest,
  TEST_USER_ID,
} from '@/lib/test-utils/api-route';

// Mock services
const mockIntegrationService = {
  getPartner: jest.fn(),
  exportAnalyticsReport: jest.fn(),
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
    badRequest: jest.fn((msg) => new Response(JSON.stringify({ error: msg }), { status: 400 })),
    notFound: jest.fn((msg) => new Response(JSON.stringify({ error: msg }), { status: 404 })),
    internal: jest.fn((msg) => new Response(JSON.stringify({ error: msg }), { status: 500 })),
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

describe('GET /api/integrations/analytics/export', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockIntegrationService.getPartner.mockResolvedValue({
      id: 'p1',
      name: 'Partner A',
      status: 'active',
    });

    mockIntegrationService.exportAnalyticsReport.mockResolvedValue(
      'Date,Partner ID,Partner Name,Partner Type,Clicks,Conversions,Revenue,Conversion Rate (%),Revenue Per Click\n' +
      '2026-01-01,p1,Partner A,affiliate,100,5,250.00,5.00,2.50'
    );
  });

  it('should return CSV file with correct headers', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest('/api/integrations/analytics/export');
    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/csv');
    expect(response.headers.get('Content-Disposition')).toContain('attachment');
    expect(response.headers.get('Content-Disposition')).toContain('.csv');
  });

  it('should include date range in filename', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest(
      '/api/integrations/analytics/export?startDate=2026-01-01&endDate=2026-01-31'
    );
    const response = await GET(request);

    expect(response.status).toBe(200);
    const disposition = response.headers.get('Content-Disposition');
    expect(disposition).toContain('2026-01-01');
    expect(disposition).toContain('2026-01-31');
  });

  it('should include partner ID in filename when filtering', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest('/api/integrations/analytics/export?partnerId=p1');
    const response = await GET(request);

    expect(response.status).toBe(200);
    const disposition = response.headers.get('Content-Disposition');
    expect(disposition).toContain('_p1_');
  });

  it('should return 404 for non-existent partner', async () => {
    mockIntegrationService.getPartner.mockResolvedValue(null);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/integrations/analytics/export?partnerId=nonexistent');
    const response = await GET(request);

    expect(response.status).toBe(404);
  });

  it('should return 400 for unsupported format', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest('/api/integrations/analytics/export?format=pdf');
    const response = await GET(request);

    expect(response.status).toBe(400);
  });

  it('should call exportAnalyticsReport with correct options', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest(
      '/api/integrations/analytics/export?startDate=2026-01-01&endDate=2026-01-31&partnerId=p1'
    );
    await GET(request);

    expect(mockIntegrationService.exportAnalyticsReport).toHaveBeenCalledWith(
      expect.objectContaining({
        partnerId: 'p1',
      })
    );
  });

  it('should return CSV content from service', async () => {
    const expectedCsv = 'Date,Partner\n2026-01-01,Partner A';
    mockIntegrationService.exportAnalyticsReport.mockResolvedValue(expectedCsv);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/integrations/analytics/export');
    const response = await GET(request);

    const text = await response.text();
    expect(text).toBe(expectedCsv);
  });
});
