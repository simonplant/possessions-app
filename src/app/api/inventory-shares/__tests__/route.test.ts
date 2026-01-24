/**
 * Unit tests for Inventory Shares API routes
 * I2-001: Read-only sharing - Share inventory with trusted person
 */

// Mock the service factory
jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn(() => ({
      getInventoryShareService: jest.fn(() => mockInventoryShareService),
    })),
  },
}));

// Mock middleware
jest.mock('@/lib/api', () => ({
  withAuth: jest.fn(
    (handler) =>
      async (request: Request, context?: { params?: Promise<unknown> }) => {
        const params = context?.params ? await context.params : undefined;
        return handler(request, { userId: 'test-user-id' }, params);
      }
  ),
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
}));

// Mock service
const mockInventoryShareService = {
  createShare: jest.fn(),
  getUserShares: jest.fn(),
  getActiveUserShares: jest.fn(),
  getShareById: jest.fn(),
  updateShare: jest.fn(),
  deleteShare: jest.fn(),
  revokeShare: jest.fn(),
  getShareAccessLog: jest.fn(),
  accessShare: jest.fn(),
};

// Mock data
const mockShare = {
  id: 'share-1',
  userId: 'test-user-id',
  shareCode: 'TESTCODE1234',
  scope: 'all',
  itemId: null,
  locationId: null,
  name: 'Test Share',
  recipientName: 'John Doe',
  recipientEmail: 'john@example.com',
  expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  maxViews: null,
  viewCount: 5,
  isActive: true,
  revokedAt: null,
  includePhotos: true,
  includeValues: false,
  includeLocations: true,
  includeNotes: false,
  lastViewedAt: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('Inventory Shares API Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
  });

  describe('POST /api/inventory-shares', () => {
    it('creates a share successfully', async () => {
      mockInventoryShareService.createShare.mockResolvedValue(mockShare);

      const { POST } = await import('../route');

      const request = new Request('http://localhost/api/inventory-shares', {
        method: 'POST',
        body: JSON.stringify({
          scope: 'all',
          name: 'Test Share',
          recipientName: 'John Doe',
          expiresInHours: 24,
        }),
      });

      const response = await POST(request as never);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data.shareCode).toBe('TESTCODE1234');
      expect(data.data.shareUrl).toBe('http://localhost:3000/view/TESTCODE1234');
      expect(data.message).toBe('Share link created successfully');
    });

    it('returns error for invalid scope', async () => {
      const { POST } = await import('../route');

      const request = new Request('http://localhost/api/inventory-shares', {
        method: 'POST',
        body: JSON.stringify({
          scope: 'invalid',
        }),
      });

      const response = await POST(request as never);

      expect(response.status).toBe(400);
    });

    it('returns error when item not found for item scope', async () => {
      mockInventoryShareService.createShare.mockRejectedValue(new Error('Item not found'));

      const { POST } = await import('../route');

      const request = new Request('http://localhost/api/inventory-shares', {
        method: 'POST',
        body: JSON.stringify({
          scope: 'item',
          itemId: 'nonexistent',
        }),
      });

      const response = await POST(request as never);

      expect(response.status).toBe(404);
    });

    it('returns error when location not found for location scope', async () => {
      mockInventoryShareService.createShare.mockRejectedValue(new Error('Location not found'));

      const { POST } = await import('../route');

      const request = new Request('http://localhost/api/inventory-shares', {
        method: 'POST',
        body: JSON.stringify({
          scope: 'location',
          locationId: 'nonexistent',
        }),
      });

      const response = await POST(request as never);

      expect(response.status).toBe(404);
    });

    it('returns error when required fields are missing', async () => {
      mockInventoryShareService.createShare.mockRejectedValue(
        new Error('itemId is required for item scope')
      );

      const { POST } = await import('../route');

      const request = new Request('http://localhost/api/inventory-shares', {
        method: 'POST',
        body: JSON.stringify({
          scope: 'item',
        }),
      });

      const response = await POST(request as never);

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/inventory-shares', () => {
    it('returns all user shares', async () => {
      mockInventoryShareService.getUserShares.mockResolvedValue([mockShare]);

      const { GET } = await import('../route');

      const request = new Request('http://localhost/api/inventory-shares');

      const response = await GET(request as never);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data).toHaveLength(1);
      expect(data.data[0].shareCode).toBe('TESTCODE1234');
      expect(data.data[0].shareUrl).toBe('http://localhost:3000/view/TESTCODE1234');
    });

    it('returns only active shares when filter applied', async () => {
      mockInventoryShareService.getActiveUserShares.mockResolvedValue([mockShare]);

      const { GET } = await import('../route');

      const request = new Request('http://localhost/api/inventory-shares?active=true');

      const response = await GET(request as never);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(mockInventoryShareService.getActiveUserShares).toHaveBeenCalledWith('test-user-id');
      expect(data.data).toHaveLength(1);
    });

    it('indicates expired and exhausted shares', async () => {
      const expiredShare = {
        ...mockShare,
        expiresAt: new Date(Date.now() - 1000),
        maxViews: 5,
        viewCount: 5,
      };
      mockInventoryShareService.getUserShares.mockResolvedValue([expiredShare]);

      const { GET } = await import('../route');

      const request = new Request('http://localhost/api/inventory-shares');

      const response = await GET(request as never);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data[0].isExpired).toBe(true);
      expect(data.data[0].isExhausted).toBe(true);
    });
  });
});

describe('Inventory Share Detail API Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
  });

  describe('GET /api/inventory-shares/[id]', () => {
    it('returns share details', async () => {
      mockInventoryShareService.getShareById.mockResolvedValue(mockShare);

      const { GET } = await import('../[id]/route');

      const request = new Request('http://localhost/api/inventory-shares/share-1');

      const response = await GET(request as never, {
        params: Promise.resolve({ id: 'share-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data.shareCode).toBe('TESTCODE1234');
    });

    it('returns 404 when share not found', async () => {
      mockInventoryShareService.getShareById.mockResolvedValue(null);

      const { GET } = await import('../[id]/route');

      const request = new Request('http://localhost/api/inventory-shares/nonexistent');

      const response = await GET(request as never, {
        params: Promise.resolve({ id: 'nonexistent' }),
      });

      expect(response.status).toBe(404);
    });
  });

  describe('PATCH /api/inventory-shares/[id]', () => {
    it('updates share settings', async () => {
      const updatedShare = { ...mockShare, name: 'Updated Name' };
      mockInventoryShareService.updateShare.mockResolvedValue(updatedShare);

      const { PATCH } = await import('../[id]/route');

      const request = new Request('http://localhost/api/inventory-shares/share-1', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'Updated Name' }),
      });

      const response = await PATCH(request as never, {
        params: Promise.resolve({ id: 'share-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data.name).toBe('Updated Name');
      expect(data.message).toBe('Share updated successfully');
    });

    it('returns 404 when share not found', async () => {
      mockInventoryShareService.updateShare.mockResolvedValue(null);

      const { PATCH } = await import('../[id]/route');

      const request = new Request('http://localhost/api/inventory-shares/nonexistent', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'New Name' }),
      });

      const response = await PATCH(request as never, {
        params: Promise.resolve({ id: 'nonexistent' }),
      });

      expect(response.status).toBe(404);
    });
  });

  describe('DELETE /api/inventory-shares/[id]', () => {
    it('deletes a share', async () => {
      mockInventoryShareService.deleteShare.mockResolvedValue(true);

      const { DELETE } = await import('../[id]/route');

      const request = new Request('http://localhost/api/inventory-shares/share-1', {
        method: 'DELETE',
      });

      const response = await DELETE(request as never, {
        params: Promise.resolve({ id: 'share-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
    });

    it('returns 404 when share not found', async () => {
      mockInventoryShareService.deleteShare.mockResolvedValue(false);

      const { DELETE } = await import('../[id]/route');

      const request = new Request('http://localhost/api/inventory-shares/nonexistent', {
        method: 'DELETE',
      });

      const response = await DELETE(request as never, {
        params: Promise.resolve({ id: 'nonexistent' }),
      });

      expect(response.status).toBe(404);
    });
  });
});

describe('Inventory Share Revoke API Route', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/inventory-shares/[id]/revoke', () => {
    it('revokes a share', async () => {
      mockInventoryShareService.revokeShare.mockResolvedValue(true);

      const { POST } = await import('../[id]/revoke/route');

      const request = new Request('http://localhost/api/inventory-shares/share-1/revoke', {
        method: 'POST',
      });

      const response = await POST(request as never, {
        params: Promise.resolve({ id: 'share-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.message).toBe('Share revoked successfully');
    });

    it('returns 404 when share not found', async () => {
      mockInventoryShareService.revokeShare.mockResolvedValue(false);

      const { POST } = await import('../[id]/revoke/route');

      const request = new Request('http://localhost/api/inventory-shares/nonexistent/revoke', {
        method: 'POST',
      });

      const response = await POST(request as never, {
        params: Promise.resolve({ id: 'nonexistent' }),
      });

      expect(response.status).toBe(404);
    });
  });
});

describe('Inventory Share Access Log API Route', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/inventory-shares/[id]/access-log', () => {
    it('returns access log for a share', async () => {
      const mockAccessLog = [
        { accessedAt: new Date().toISOString(), ipAddress: '192.168.1.1', userAgent: 'Mozilla/5.0' },
        { accessedAt: new Date().toISOString(), ipAddress: '10.0.0.1', userAgent: 'Chrome/100' },
      ];
      mockInventoryShareService.getShareAccessLog.mockResolvedValue(mockAccessLog);

      const { GET } = await import('../[id]/access-log/route');

      const request = new Request('http://localhost/api/inventory-shares/share-1/access-log');

      const response = await GET(request as never, {
        params: Promise.resolve({ id: 'share-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data).toHaveLength(2);
    });

    it('returns 404 when share not found', async () => {
      mockInventoryShareService.getShareAccessLog.mockRejectedValue(new Error('Share not found'));

      const { GET } = await import('../[id]/access-log/route');

      const request = new Request('http://localhost/api/inventory-shares/nonexistent/access-log');

      const response = await GET(request as never, {
        params: Promise.resolve({ id: 'nonexistent' }),
      });

      expect(response.status).toBe(404);
    });
  });
});

describe('Public View API Route', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/view/[code]', () => {
    it('returns shared inventory data', async () => {
      const mockSharedData = {
        share: {
          name: 'Test Share',
          scope: 'all',
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        },
        items: [
          {
            id: 'item-1',
            name: 'Test Item',
            description: 'A test item',
            category: 'Electronics',
          },
        ],
        totalItems: 1,
      };
      mockInventoryShareService.accessShare.mockResolvedValue(mockSharedData);

      const { GET } = await import('../../view/[code]/route');

      const request = new Request('http://localhost/api/view/TESTCODE1234', {
        headers: {
          'x-forwarded-for': '192.168.1.1',
          'user-agent': 'Mozilla/5.0',
        },
      });

      const response = await GET(request as never, { params: Promise.resolve({ code: 'TESTCODE1234' }) });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data.items).toHaveLength(1);
      expect(data.data.share.name).toBe('Test Share');
    });

    it('returns 404 for invalid or expired share', async () => {
      mockInventoryShareService.accessShare.mockResolvedValue(null);

      const { GET } = await import('../../view/[code]/route');

      const request = new Request('http://localhost/api/view/INVALIDCODE');

      const response = await GET(request as never, { params: Promise.resolve({ code: 'INVALIDCODE' }) });
      const data = await response.json();

      expect(response.status).toBe(404);
      expect(data.error).toBe('Share not found, expired, or has reached its view limit');
    });

    it('passes access info from request headers', async () => {
      mockInventoryShareService.accessShare.mockResolvedValue({ share: {}, items: [], totalItems: 0 });

      const { GET } = await import('../../view/[code]/route');

      const request = new Request('http://localhost/api/view/TESTCODE1234', {
        headers: {
          'x-forwarded-for': '203.0.113.1, 10.0.0.1',
          'user-agent': 'TestBrowser/1.0',
        },
      });

      await GET(request as never, { params: Promise.resolve({ code: 'TESTCODE1234' }) });

      expect(mockInventoryShareService.accessShare).toHaveBeenCalledWith('TESTCODE1234', {
        ipAddress: '203.0.113.1',
        userAgent: 'TestBrowser/1.0',
      });
    });
  });
});
