/**
 * Tests for /api/printer-marketplace endpoint
 * HW-INT-001: Label printer marketplace - Brother, DYMO, Rollo affiliate
 */

import {
  createGetRequest,
  parseResponse,
  TEST_USER_ID,
} from '@/lib/test-utils/api-route';

// Mock PrinterMarketplaceService
const mockPrinterMarketplaceService = {
  getProducts: jest.fn(),
  getProductById: jest.fn(),
  getRecommendations: jest.fn(),
  getLabelSupplies: jest.fn(),
  getTroubleshootingResources: jest.fn(),
  getSetupGuideUrl: jest.fn(),
  getTroubleshootingUrl: jest.fn(),
  generateAffiliateLink: jest.fn(),
  trackClick: jest.fn(),
  recordConversion: jest.fn(),
  getAnalytics: jest.fn(),
};

jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn(() => ({
      getPrinterMarketplaceService: jest.fn(() => mockPrinterMarketplaceService),
    })),
  },
}));

// Mock middleware
jest.mock('@/lib/api/middleware', () => ({
  withAuth: jest.fn((handler) => async (request: Request) => {
    return handler(request, { userId: TEST_USER_ID, session: { user: { id: TEST_USER_ID } } });
  }),
}));

// Mock error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
  logWarning: jest.fn(),
}));

const mockProduct = {
  id: 'brother-ql-820nwb',
  brand: 'Brother',
  model: 'QL-820NWB',
  name: 'Brother QL-820NWB Professional Label Printer',
  description: 'Professional wireless label printer',
  printerType: 'brother_ql',
  connectionTypes: ['bluetooth', 'wifi', 'usb'],
  priceUsd: 229.99,
  rating: 4.5,
  reviewCount: 1247,
  inStock: true,
  useCases: ['home', 'office'],
};

describe('GET /api/printer-marketplace', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return all products when no filters applied', async () => {
    mockPrinterMarketplaceService.getProducts.mockResolvedValueOnce([mockProduct]);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/printer-marketplace');
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data).toHaveLength(1);
    expect(data.data[0].brand).toBe('Brother');
  });

  it('should pass brand filter to service', async () => {
    mockPrinterMarketplaceService.getProducts.mockResolvedValueOnce([mockProduct]);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/printer-marketplace', { brand: 'Brother' });
    const response = await GET(request);

    await parseResponse(response);
    expect(mockPrinterMarketplaceService.getProducts).toHaveBeenCalledWith(
      expect.objectContaining({ brand: 'Brother' })
    );
  });

  it('should pass useCase filter to service', async () => {
    mockPrinterMarketplaceService.getProducts.mockResolvedValueOnce([mockProduct]);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/printer-marketplace', { useCase: 'home' });
    const response = await GET(request);

    await parseResponse(response);
    expect(mockPrinterMarketplaceService.getProducts).toHaveBeenCalledWith(
      expect.objectContaining({ useCase: 'home' })
    );
  });

  it('should pass connectionType filter to service', async () => {
    mockPrinterMarketplaceService.getProducts.mockResolvedValueOnce([mockProduct]);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/printer-marketplace', { connectionType: 'bluetooth' });
    const response = await GET(request);

    await parseResponse(response);
    expect(mockPrinterMarketplaceService.getProducts).toHaveBeenCalledWith(
      expect.objectContaining({ connectionType: 'bluetooth' })
    );
  });

  it('should pass maxPrice filter to service', async () => {
    mockPrinterMarketplaceService.getProducts.mockResolvedValueOnce([mockProduct]);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/printer-marketplace', { maxPrice: '200' });
    const response = await GET(request);

    await parseResponse(response);
    expect(mockPrinterMarketplaceService.getProducts).toHaveBeenCalledWith(
      expect.objectContaining({ maxPrice: 200 })
    );
  });

  it('should pass inStock filter to service', async () => {
    mockPrinterMarketplaceService.getProducts.mockResolvedValueOnce([mockProduct]);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/printer-marketplace', { inStock: 'true' });
    const response = await GET(request);

    await parseResponse(response);
    expect(mockPrinterMarketplaceService.getProducts).toHaveBeenCalledWith(
      expect.objectContaining({ inStock: true })
    );
  });

  it('should handle service errors gracefully', async () => {
    mockPrinterMarketplaceService.getProducts.mockRejectedValueOnce(new Error('Service error'));

    const { GET } = await import('../route');
    const request = createGetRequest('/api/printer-marketplace');
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(500);
    expect(data.error).toBe('Failed to load printer products');
  });
});

describe('GET /api/printer-marketplace/recommendations', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return recommendations for default use case', async () => {
    const mockRecommendation = {
      printer: mockProduct,
      reason: 'Great value',
      matchScore: 85,
    };
    mockPrinterMarketplaceService.getRecommendations.mockResolvedValueOnce([mockRecommendation]);

    const { GET } = await import('../recommendations/route');
    const request = createGetRequest('/api/printer-marketplace/recommendations');
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data).toHaveLength(1);
    expect(data.data[0].matchScore).toBe(85);
  });

  it('should pass useCase to service', async () => {
    mockPrinterMarketplaceService.getRecommendations.mockResolvedValueOnce([]);

    const { GET } = await import('../recommendations/route');
    const request = createGetRequest('/api/printer-marketplace/recommendations', {
      useCase: 'warehouse',
    });
    const response = await GET(request);

    await parseResponse(response);
    expect(mockPrinterMarketplaceService.getRecommendations).toHaveBeenCalledWith('warehouse');
  });

  it('should limit to top 5 recommendations', async () => {
    const recommendations = Array(10)
      .fill(null)
      .map((_, i) => ({
        printer: { ...mockProduct, id: `printer-${i}` },
        reason: 'Great',
        matchScore: 90 - i,
      }));
    mockPrinterMarketplaceService.getRecommendations.mockResolvedValueOnce(recommendations);

    const { GET } = await import('../recommendations/route');
    const request = createGetRequest('/api/printer-marketplace/recommendations');
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data).toHaveLength(5);
  });
});

describe('GET /api/printer-marketplace/supplies', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return all supplies when no filter', async () => {
    const mockSupply = {
      id: 'brother-dk-2205',
      brand: 'Brother',
      name: 'DK-2205',
      priceUsd: 19.99,
    };
    mockPrinterMarketplaceService.getLabelSupplies.mockResolvedValueOnce([mockSupply]);

    const { GET } = await import('../supplies/route');
    const request = createGetRequest('/api/printer-marketplace/supplies');
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data).toHaveLength(1);
  });

  it('should filter by printerId', async () => {
    mockPrinterMarketplaceService.getLabelSupplies.mockResolvedValueOnce([]);

    const { GET } = await import('../supplies/route');
    const request = createGetRequest('/api/printer-marketplace/supplies', {
      printerId: 'brother-ql-820nwb',
    });
    const response = await GET(request);

    await parseResponse(response);
    expect(mockPrinterMarketplaceService.getLabelSupplies).toHaveBeenCalledWith(
      'brother-ql-820nwb'
    );
  });
});

describe('GET /api/printer-marketplace/troubleshooting', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return all troubleshooting resources', async () => {
    const mockResource = {
      brand: 'Brother',
      url: 'https://support.brother.com',
      description: 'Brother support',
    };
    mockPrinterMarketplaceService.getTroubleshootingResources.mockResolvedValueOnce([mockResource]);

    const { GET } = await import('../troubleshooting/route');
    const request = createGetRequest('/api/printer-marketplace/troubleshooting');
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data).toHaveLength(1);
    expect(data.data[0].brand).toBe('Brother');
  });

  it('should return printer-specific resources when printerId provided', async () => {
    mockPrinterMarketplaceService.getSetupGuideUrl.mockResolvedValueOnce(
      'https://support.brother.com/setup'
    );
    mockPrinterMarketplaceService.getTroubleshootingUrl.mockResolvedValueOnce(
      'https://support.brother.com/faq'
    );

    const { GET } = await import('../troubleshooting/route');
    const request = createGetRequest('/api/printer-marketplace/troubleshooting', {
      printerId: 'brother-ql-820nwb',
    });
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data.printerId).toBe('brother-ql-820nwb');
    expect(data.data.setupGuide).toContain('setup');
    expect(data.data.troubleshooting).toContain('faq');
  });
});

describe('POST /api/printer-marketplace/track', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should track click and return affiliate link', async () => {
    mockPrinterMarketplaceService.generateAffiliateLink.mockResolvedValueOnce({
      url: 'https://example.com/tracked',
      trackingId: 'track-123',
    });
    mockPrinterMarketplaceService.trackClick.mockResolvedValueOnce({
      success: true,
      clickId: 'click-456',
    });

    const { POST } = await import('../track/route');
    const request = new Request('http://localhost/api/printer-marketplace/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: 'brother-ql-820nwb',
        placement: 'product_card',
      }),
    });
    const response = await POST(request as unknown as import('next/server').NextRequest);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data.url).toBe('https://example.com/tracked');
    expect(data.data.trackingId).toBe('track-123');
    expect(data.data.clickId).toBe('click-456');
  });

  it('should require productId', async () => {
    const { POST } = await import('../track/route');
    const request = new Request('http://localhost/api/printer-marketplace/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const response = await POST(request as unknown as import('next/server').NextRequest);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(400);
    expect(data.error).toBe('productId is required');
  });

  it('should return 404 for non-existent product', async () => {
    mockPrinterMarketplaceService.generateAffiliateLink.mockResolvedValueOnce(null);

    const { POST } = await import('../track/route');
    const request = new Request('http://localhost/api/printer-marketplace/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: 'non-existent',
      }),
    });
    const response = await POST(request as unknown as import('next/server').NextRequest);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Product not found');
  });
});

describe('GET /api/printer-marketplace/[id]', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return product with compatible supplies', async () => {
    mockPrinterMarketplaceService.getProductById.mockResolvedValueOnce(mockProduct);
    mockPrinterMarketplaceService.getLabelSupplies.mockResolvedValueOnce([
      { id: 'supply-1', name: 'Labels' },
    ]);

    const { GET } = await import('../[id]/route');
    const request = createGetRequest('/api/printer-marketplace/brother-ql-820nwb');
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(200);
    expect(data.data.brand).toBe('Brother');
    expect(data.data.compatibleSupplies).toHaveLength(1);
  });

  it('should return 404 for non-existent product', async () => {
    mockPrinterMarketplaceService.getProductById.mockResolvedValueOnce(null);

    const { GET } = await import('../[id]/route');
    const request = createGetRequest('/api/printer-marketplace/non-existent');
    const response = await GET(request);

    const { status, data } = await parseResponse(response);
    expect(status).toBe(404);
    expect(data.error).toBe('Printer not found');
  });
});
