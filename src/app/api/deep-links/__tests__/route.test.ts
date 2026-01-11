/**
 * Unit tests for Deep Links API routes
 * INTEG-002: Deep linking service - Generate tracked links to partners
 */

// Mock the service factory
jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn(() => ({
      getDeepLinkService: jest.fn(() => mockDeepLinkService),
      getIntegrationService: jest.fn(() => mockIntegrationService),
    })),
  },
}));

// Mock middleware
jest.mock('@/lib/api/middleware', () => ({
  withAuth: jest.fn((handler) => async (request: Request) => {
    return handler(request, { userId: 'test-user-id' });
  }),
  parseJsonBody: jest.fn(async <T>(request: Request) => {
    try {
      const data = await request.json();
      return { success: true, data: data as T };
    } catch {
      return {
        success: false,
        response: new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400 }),
      };
    }
  }),
  ApiError: {
    badRequest: jest.fn((message: string) =>
      new Response(JSON.stringify({ error: message }), { status: 400 })
    ),
    notFound: jest.fn((message: string) =>
      new Response(JSON.stringify({ error: message }), { status: 404 })
    ),
  },
  verifyOwnership: jest.fn(),
}));

// Mock services
const mockDeepLinkService = {
  generateDeepLink: jest.fn(),
  getUserLinks: jest.fn(),
  resolveShortCode: jest.fn(),
  trackClick: jest.fn(),
  detectPlatform: jest.fn(),
  getPlatformUrl: jest.fn(),
  getPartnerTemplates: jest.fn(),
  createTemplate: jest.fn(),
  getUserAnalytics: jest.fn(),
  getPartnerAnalytics: jest.fn(),
  refreshLink: jest.fn(),
  revokeLink: jest.fn(),
};

const mockIntegrationService = {
  getPartner: jest.fn(),
  isIntegrationEnabled: jest.fn(),
};

// Mock data
const mockPartner = {
  id: 'partner-1',
  name: 'Test Partner',
  status: 'active',
};

const mockDeepLink = {
  id: 'link-1',
  shortCode: 'abc123xyz0',
  userId: 'test-user-id',
  partnerId: 'partner-1',
  webUrl: 'https://partner.example.com/product?ref=abc123xyz0',
  iosUrl: 'partnerapp://product?ref=abc123xyz0',
  androidUrl: 'intent://product#Intent;scheme=partnerapp;end',
  status: 'active',
  clickCount: 5,
  maxClicks: 0,
  expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  lastClickedAt: new Date(),
  itemId: 'item-1',
  inventoryContext: { itemName: 'Camera', category: 'Electronics' },
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockUrls = {
  web: 'https://partner.example.com/product?ref=abc123xyz0',
  ios: 'partnerapp://product?ref=abc123xyz0',
  android: 'intent://product#Intent;scheme=partnerapp;end',
  shortLink: 'https://possessions.app/go/abc123xyz0',
};

describe('Deep Links API Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/deep-links', () => {
    it('generates a deep link successfully', async () => {
      mockIntegrationService.getPartner.mockResolvedValue(mockPartner);
      mockIntegrationService.isIntegrationEnabled.mockResolvedValue(true);
      mockDeepLinkService.generateDeepLink.mockResolvedValue({
        deepLink: mockDeepLink,
        urls: mockUrls,
      });

      // Import after mocks are set up
      const { POST } = await import('../route');

      const request = new Request('http://localhost/api/deep-links', {
        method: 'POST',
        body: JSON.stringify({
          partnerId: 'partner-1',
          itemId: 'item-1',
          sourceType: 'item_detail',
        }),
      });

      const response = await POST(request as never);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data.shortCode).toBe('abc123xyz0');
      expect(data.data.urls).toBeDefined();
    });

    it('returns error for missing partnerId', async () => {
      const { POST } = await import('../route');

      const request = new Request('http://localhost/api/deep-links', {
        method: 'POST',
        body: JSON.stringify({}),
      });

      const response = await POST(request as never);

      expect(response.status).toBe(400);
    });

    it('returns error for inactive partner', async () => {
      mockIntegrationService.getPartner.mockResolvedValue({ ...mockPartner, status: 'inactive' });

      const { POST } = await import('../route');

      const request = new Request('http://localhost/api/deep-links', {
        method: 'POST',
        body: JSON.stringify({ partnerId: 'partner-1' }),
      });

      const response = await POST(request as never);

      expect(response.status).toBe(404);
    });

    it('returns error when integration is disabled for user', async () => {
      mockIntegrationService.getPartner.mockResolvedValue(mockPartner);
      mockIntegrationService.isIntegrationEnabled.mockResolvedValue(false);

      const { POST } = await import('../route');

      const request = new Request('http://localhost/api/deep-links', {
        method: 'POST',
        body: JSON.stringify({ partnerId: 'partner-1' }),
      });

      const response = await POST(request as never);

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/deep-links', () => {
    it('returns user links', async () => {
      mockDeepLinkService.getUserLinks.mockResolvedValue([mockDeepLink]);

      const { GET } = await import('../route');

      const request = new Request('http://localhost/api/deep-links');

      const response = await GET(request as never);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data).toHaveLength(1);
      expect(data.data[0].shortCode).toBe('abc123xyz0');
    });

    it('filters by status', async () => {
      mockDeepLinkService.getUserLinks.mockResolvedValue([mockDeepLink]);

      const { GET } = await import('../route');

      const request = new Request('http://localhost/api/deep-links?status=active');

      await GET(request as never);

      expect(mockDeepLinkService.getUserLinks).toHaveBeenCalledWith(
        'test-user-id',
        expect.objectContaining({ status: 'active' })
      );
    });

    it('applies pagination', async () => {
      mockDeepLinkService.getUserLinks.mockResolvedValue([mockDeepLink]);

      const { GET } = await import('../route');

      const request = new Request('http://localhost/api/deep-links?limit=10&offset=5');

      const response = await GET(request as never);
      const data = await response.json();

      expect(data.meta.limit).toBe(10);
      expect(data.meta.offset).toBe(5);
    });

    it('caps limit at 100', async () => {
      mockDeepLinkService.getUserLinks.mockResolvedValue([]);

      const { GET } = await import('../route');

      const request = new Request('http://localhost/api/deep-links?limit=200');

      await GET(request as never);

      expect(mockDeepLinkService.getUserLinks).toHaveBeenCalledWith(
        'test-user-id',
        expect.objectContaining({ limit: 100 })
      );
    });
  });
});

describe('Deep Links Resolve API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/deep-links/resolve', () => {
    it('resolves a short code', async () => {
      mockDeepLinkService.resolveShortCode.mockResolvedValue({
        deepLink: mockDeepLink,
        urls: mockUrls,
      });
      mockDeepLinkService.detectPlatform.mockReturnValue('web');
      mockDeepLinkService.getPlatformUrl.mockReturnValue(mockDeepLink.webUrl);
      mockDeepLinkService.trackClick.mockResolvedValue({ id: 'click-1' });

      const { GET } = await import('../resolve/route');

      const request = new Request('http://localhost/api/deep-links/resolve?code=abc123xyz0', {
        headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      });

      const response = await GET(request as never);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data.url).toBeDefined();
      expect(mockDeepLinkService.trackClick).toHaveBeenCalled();
    });

    it('returns error for missing code', async () => {
      const { GET } = await import('../resolve/route');

      const request = new Request('http://localhost/api/deep-links/resolve');

      const response = await GET(request as never);

      expect(response.status).toBe(400);
    });

    it('returns error for invalid code', async () => {
      mockDeepLinkService.resolveShortCode.mockResolvedValue(null);

      const { GET } = await import('../resolve/route');

      const request = new Request('http://localhost/api/deep-links/resolve?code=invalid');

      const response = await GET(request as never);

      expect(response.status).toBe(404);
    });

    it('detects mobile platform', async () => {
      mockDeepLinkService.resolveShortCode.mockResolvedValue({
        deepLink: mockDeepLink,
        urls: mockUrls,
      });
      mockDeepLinkService.detectPlatform.mockReturnValue('ios');
      mockDeepLinkService.getPlatformUrl.mockReturnValue(mockDeepLink.iosUrl);
      mockDeepLinkService.trackClick.mockResolvedValue({ id: 'click-1' });

      const { GET } = await import('../resolve/route');

      const request = new Request('http://localhost/api/deep-links/resolve?code=abc123xyz0', {
        headers: { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0)' },
      });

      await GET(request as never);

      expect(mockDeepLinkService.detectPlatform).toHaveBeenCalled();
    });
  });

  describe('POST /api/deep-links/resolve', () => {
    it('resolves with explicit context', async () => {
      mockDeepLinkService.resolveShortCode.mockResolvedValue({
        deepLink: mockDeepLink,
        urls: mockUrls,
      });
      mockDeepLinkService.detectPlatform.mockReturnValue('web');
      mockDeepLinkService.getPlatformUrl.mockReturnValue(mockDeepLink.webUrl);
      mockDeepLinkService.trackClick.mockResolvedValue({ id: 'click-1' });

      const { POST } = await import('../resolve/route');

      const request = new Request('http://localhost/api/deep-links/resolve', {
        method: 'POST',
        body: JSON.stringify({
          shortCode: 'abc123xyz0',
          platform: 'web',
          deviceType: 'desktop',
        }),
      });

      const response = await POST(request as never);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data.clickId).toBeDefined();
      expect(data.data.urls).toBeDefined();
    });

    it('returns error for invalid platform', async () => {
      const { POST } = await import('../resolve/route');

      const request = new Request('http://localhost/api/deep-links/resolve', {
        method: 'POST',
        body: JSON.stringify({
          shortCode: 'abc123xyz0',
          platform: 'invalid',
        }),
      });

      const response = await POST(request as never);

      expect(response.status).toBe(400);
    });
  });
});

describe('Deep Links Templates API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/deep-links/templates', () => {
    it('returns templates for a partner', async () => {
      const mockTemplate = {
        id: 'template-1',
        partnerId: 'partner-1',
        name: 'Product Search',
        webUrlTemplate: 'https://partner.example.com/search?q={{itemName}}',
        isActive: true,
      };

      mockIntegrationService.getPartner.mockResolvedValue(mockPartner);
      mockDeepLinkService.getPartnerTemplates.mockResolvedValue([mockTemplate]);

      const { GET } = await import('../templates/route');

      const request = new Request('http://localhost/api/deep-links/templates?partnerId=partner-1');

      const response = await GET(request as never);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data).toHaveLength(1);
      expect(data.data[0].name).toBe('Product Search');
    });

    it('returns error when partnerId is missing', async () => {
      const { GET } = await import('../templates/route');

      const request = new Request('http://localhost/api/deep-links/templates');

      const response = await GET(request as never);

      expect(response.status).toBe(400);
    });

    it('returns error when partner not found', async () => {
      mockIntegrationService.getPartner.mockResolvedValue(null);

      const { GET } = await import('../templates/route');

      const request = new Request('http://localhost/api/deep-links/templates?partnerId=invalid');

      const response = await GET(request as never);

      expect(response.status).toBe(404);
    });
  });

  describe('POST /api/deep-links/templates', () => {
    it('creates a template successfully', async () => {
      const mockTemplate = {
        id: 'template-1',
        partnerId: 'partner-1',
        name: 'Product Search',
        webUrlTemplate: 'https://partner.example.com/search?q={{itemName}}',
        isActive: true,
        createdAt: new Date(),
      };

      mockIntegrationService.getPartner.mockResolvedValue(mockPartner);
      mockDeepLinkService.createTemplate.mockResolvedValue(mockTemplate);

      const { POST } = await import('../templates/route');

      const request = new Request('http://localhost/api/deep-links/templates', {
        method: 'POST',
        body: JSON.stringify({
          partnerId: 'partner-1',
          name: 'Product Search',
          webUrlTemplate: 'https://partner.example.com/search?q={{itemName}}',
        }),
      });

      const response = await POST(request as never);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data.name).toBe('Product Search');
    });

    it('returns error for missing required fields', async () => {
      const { POST } = await import('../templates/route');

      const request = new Request('http://localhost/api/deep-links/templates', {
        method: 'POST',
        body: JSON.stringify({ partnerId: 'partner-1' }),
      });

      const response = await POST(request as never);

      expect(response.status).toBe(400);
    });
  });
});

describe('Deep Links Analytics API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/deep-links/analytics', () => {
    it('returns user analytics', async () => {
      const mockAnalytics = {
        totalLinks: 10,
        activeLinks: 8,
        totalClicks: 50,
        uniqueLinks: 10,
        conversionCount: 5,
        conversionRate: 0.1,
        clicksByPlatform: { web: 30, ios: 15, android: 5 },
      };

      mockDeepLinkService.getUserAnalytics.mockResolvedValue(mockAnalytics);

      const { GET } = await import('../analytics/route');

      const request = new Request('http://localhost/api/deep-links/analytics');

      const response = await GET(request as never);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data.totalLinks).toBe(10);
      expect(data.data.totalClicks).toBe(50);
    });

    it('returns partner-specific analytics', async () => {
      const mockAnalytics = {
        totalLinks: 5,
        activeLinks: 4,
        totalClicks: 25,
        uniqueLinks: 5,
        conversionCount: 2,
        conversionRate: 0.08,
        clicksByPlatform: { web: 15, ios: 8, android: 2 },
      };

      mockDeepLinkService.getPartnerAnalytics.mockResolvedValue(mockAnalytics);

      const { GET } = await import('../analytics/route');

      const request = new Request(
        'http://localhost/api/deep-links/analytics?partnerId=partner-1'
      );

      const response = await GET(request as never);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.meta.partnerId).toBe('partner-1');
    });

    it('applies date filters', async () => {
      mockDeepLinkService.getUserAnalytics.mockResolvedValue({
        totalLinks: 0,
        activeLinks: 0,
        totalClicks: 0,
        uniqueLinks: 0,
        conversionCount: 0,
        conversionRate: 0,
        clicksByPlatform: { web: 0, ios: 0, android: 0 },
      });

      const { GET } = await import('../analytics/route');

      const request = new Request(
        'http://localhost/api/deep-links/analytics?startDate=2026-01-01&endDate=2026-01-10'
      );

      const response = await GET(request as never);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.meta.startDate).toBeDefined();
      expect(data.meta.endDate).toBeDefined();
    });

    it('returns error for invalid date format', async () => {
      const { GET } = await import('../analytics/route');

      const request = new Request(
        'http://localhost/api/deep-links/analytics?startDate=invalid-date'
      );

      const response = await GET(request as never);

      expect(response.status).toBe(400);
    });
  });
});

describe('Deep Links Manage API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/deep-links/manage', () => {
    it('refreshes a link', async () => {
      mockDeepLinkService.refreshLink.mockResolvedValue({
        ...mockDeepLink,
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
        refreshedAt: new Date(),
      });

      const { POST } = await import('../manage/route');

      const request = new Request('http://localhost/api/deep-links/manage', {
        method: 'POST',
        body: JSON.stringify({
          linkId: 'link-1',
          action: 'refresh',
          expirationHours: 48,
        }),
      });

      const response = await POST(request as never);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data.message).toBe('Link refreshed successfully');
    });

    it('revokes a link', async () => {
      mockDeepLinkService.revokeLink.mockResolvedValue(true);

      const { POST } = await import('../manage/route');

      const request = new Request('http://localhost/api/deep-links/manage', {
        method: 'POST',
        body: JSON.stringify({
          linkId: 'link-1',
          action: 'revoke',
        }),
      });

      const response = await POST(request as never);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data.status).toBe('revoked');
    });

    it('returns error for invalid action', async () => {
      const { POST } = await import('../manage/route');

      const request = new Request('http://localhost/api/deep-links/manage', {
        method: 'POST',
        body: JSON.stringify({
          linkId: 'link-1',
          action: 'invalid',
        }),
      });

      const response = await POST(request as never);

      expect(response.status).toBe(400);
    });

    it('returns error when refresh fails', async () => {
      mockDeepLinkService.refreshLink.mockResolvedValue(null);

      const { POST } = await import('../manage/route');

      const request = new Request('http://localhost/api/deep-links/manage', {
        method: 'POST',
        body: JSON.stringify({
          linkId: 'link-1',
          action: 'refresh',
        }),
      });

      const response = await POST(request as never);

      expect(response.status).toBe(400);
    });

    it('returns error when revoke fails', async () => {
      mockDeepLinkService.revokeLink.mockResolvedValue(false);

      const { POST } = await import('../manage/route');

      const request = new Request('http://localhost/api/deep-links/manage', {
        method: 'POST',
        body: JSON.stringify({
          linkId: 'link-1',
          action: 'revoke',
        }),
      });

      const response = await POST(request as never);

      expect(response.status).toBe(404);
    });
  });
});
