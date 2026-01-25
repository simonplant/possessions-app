import { AmazonProductService } from '@/services/amazon-product';

// Mock fetch globally
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Create a fresh mock database for each test
function createMockDb() {
  const mockDb = {
    insert: jest.fn().mockReturnThis(),
    values: jest.fn().mockReturnThis(),
    returning: jest.fn(),
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    limit: jest.fn(),
    onConflictDoUpdate: jest.fn().mockReturnThis(),
    query: {
      amazonProducts: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
    },
  };
  return mockDb;
}

// Mock crypto for AWS signature
const mockDigest = jest.fn().mockResolvedValue(new ArrayBuffer(32));
const mockSign = jest.fn().mockResolvedValue(new ArrayBuffer(32));
const mockImportKey = jest.fn().mockResolvedValue({});

Object.defineProperty(global, 'crypto', {
  value: {
    subtle: {
      digest: mockDigest,
      sign: mockSign,
      importKey: mockImportKey,
    },
    randomUUID: () => 'test-uuid-123',
  },
});

describe('AmazonProductService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('isConfigured', () => {
    it('returns false when API credentials are not provided', () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      const service = new AmazonProductService(mockDb);
      expect(service.isConfigured()).toBe(false);
    });

    it('returns true when API credentials are provided', () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      const configuredService = new AmazonProductService(mockDb, {
        accessKey: 'test-access-key',
        secretKey: 'test-secret-key',
        partnerTag: 'test-tag-20',
      });
      expect(configuredService.isConfigured()).toBe(true);
    });
  });

  describe('lookupByAsin', () => {
    it('returns error for invalid ASIN format', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      const service = new AmazonProductService(mockDb);
      const result = await service.lookupByAsin('invalid');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid ASIN format');
    });

    it('returns error for ASIN with special characters', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      const service = new AmazonProductService(mockDb);
      const result = await service.lookupByAsin('B0ABC!@#$%');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid ASIN format');
    });

    it('returns cached product when available', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      const cachedProduct = {
        id: 'test-id',
        asin: 'B0ABCDEFGH',
        title: 'Test Product',
        brand: 'Test Brand',
        currentPrice: 29.99,
        currency: 'USD',
        isPrime: 'true',
        detailPageUrl: 'https://amazon.com/dp/B0ABCDEFGH',
        expiresAt: new Date(Date.now() + 86400000), // Expires tomorrow
        hitCount: 5,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockDb.limit.mockResolvedValueOnce([cachedProduct]);

      const service = new AmazonProductService(mockDb);
      const result = await service.lookupByAsin('B0ABCDEFGH');

      expect(result.success).toBe(true);
      expect(result.cached).toBe(true);
      expect(result.product?.asin).toBe('B0ABCDEFGH');
      expect(result.product?.title).toBe('Test Product');
    });

    it('returns API not configured error when cache miss and no config', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      mockDb.limit.mockResolvedValueOnce([]); // Cache miss

      const service = new AmazonProductService(mockDb);
      const result = await service.lookupByAsin('B0ABCDEFGH');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Amazon API not configured');
    });
  });

  describe('lookupByBarcode', () => {
    it('returns cached product when barcode matches', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      const cachedProduct = {
        id: 'test-id',
        asin: 'B0ABCDEFGH',
        upc: '012345678901',
        title: 'Test Product',
        brand: 'Test Brand',
        currentPrice: 19.99,
        currency: 'USD',
        isPrime: 'false',
        expiresAt: new Date(Date.now() + 86400000),
        hitCount: 3,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockDb.limit.mockResolvedValueOnce([cachedProduct]);

      const service = new AmazonProductService(mockDb);
      const result = await service.lookupByBarcode('012345678901');

      expect(result.success).toBe(true);
      expect(result.cached).toBe(true);
      expect(result.product?.asin).toBe('B0ABCDEFGH');
    });
  });

  describe('generateAffiliateLink', () => {
    it('generates basic affiliate link', () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      const service = new AmazonProductService(mockDb);
      const url = service.generateAffiliateLink('B0ABCDEFGH');

      expect(url).toBe('https://www.amazon.com/dp/B0ABCDEFGH');
    });

    it('includes partner tag when configured', () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      const configuredService = new AmazonProductService(mockDb, {
        accessKey: 'test-key',
        secretKey: 'test-secret',
        partnerTag: 'my-tag-20',
      });

      const url = configuredService.generateAffiliateLink('B0ABCDEFGH');

      expect(url).toContain('tag=my-tag-20');
    });

    it('includes campaign and placement parameters', () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      const configuredService = new AmazonProductService(mockDb, {
        accessKey: 'test-key',
        secretKey: 'test-secret',
        partnerTag: 'my-tag-20',
      });

      const url = configuredService.generateAffiliateLink('B0ABCDEFGH', {
        campaign: 'buy-again',
        placement: 'item-detail',
      });

      expect(url).toContain('tag=my-tag-20');
      expect(url).toContain('camp=buy-again');
      expect(url).toContain('creative=item-detail');
    });
  });

  describe('matchItem', () => {
    it('returns no match when search fails', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      // Service not configured, search will fail
      const service = new AmazonProductService(mockDb);
      const result = await service.matchItem('Test Product');

      expect(result.success).toBe(false);
      expect(result.matchType).toBe('none');
      expect(result.confidence).toBe(0);
    });
  });

  describe('getRateLimitStatus', () => {
    it('returns initial rate limit status', () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      const service = new AmazonProductService(mockDb);
      const status = service.getRateLimitStatus();

      expect(status.isLimited).toBe(false);
      expect(status.backoffEndsAt).toBeNull();
      expect(status.failures).toBe(0);
    });
  });

  describe('cleanupExpiredCache', () => {
    it('deletes expired cache entries', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      mockDb.returning.mockResolvedValueOnce([{ id: '1' }, { id: '2' }]);

      const service = new AmazonProductService(mockDb);
      const deleted = await service.cleanupExpiredCache();

      expect(deleted).toBe(2);
      expect(mockDb.delete).toHaveBeenCalled();
    });

    it('returns 0 when no expired entries', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      mockDb.returning.mockResolvedValueOnce([]);

      const service = new AmazonProductService(mockDb);
      const deleted = await service.cleanupExpiredCache();

      expect(deleted).toBe(0);
    });
  });

  describe('getCacheStats', () => {
    it('returns cache statistics', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      mockDb.from.mockResolvedValueOnce([
        { total: 100, expired: 5, avgHits: 3.5 },
      ]);

      const service = new AmazonProductService(mockDb);
      const stats = await service.getCacheStats();

      expect(stats.totalEntries).toBe(100);
      expect(stats.expiredEntries).toBe(5);
      expect(stats.avgHitCount).toBe(3.5);
    });

    it('handles empty cache', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      mockDb.from.mockResolvedValueOnce([
        { total: 0, expired: 0, avgHits: null },
      ]);

      const service = new AmazonProductService(mockDb);
      const stats = await service.getCacheStats();

      expect(stats.totalEntries).toBe(0);
      expect(stats.expiredEntries).toBe(0);
      expect(stats.avgHitCount).toBe(0);
    });
  });

  describe('getBuyAgainContext', () => {
    it('returns null when no match found', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      mockDb.limit.mockResolvedValue([]); // Cache miss

      // Service not configured, will fail to match
      const service = new AmazonProductService(mockDb);
      const context = await service.getBuyAgainContext('item-123', 'Unknown Product');

      expect(context).toBeNull();
    });

    it('returns context with cached ASIN', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      const cachedProduct = {
        id: 'test-id',
        asin: 'B0ABCDEFGH',
        title: 'Test Product',
        brand: 'Test Brand',
        currentPrice: 29.99,
        currency: 'USD',
        isPrime: 'true',
        detailPageUrl: 'https://amazon.com/dp/B0ABCDEFGH',
        expiresAt: new Date(Date.now() + 86400000),
        hitCount: 5,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockDb.limit.mockResolvedValueOnce([cachedProduct]);

      const service = new AmazonProductService(mockDb);
      const context = await service.getBuyAgainContext('item-123', 'Test Product', {
        asin: 'B0ABCDEFGH',
        purchasePrice: 24.99,
      });

      expect(context).not.toBeNull();
      expect(context?.asin).toBe('B0ABCDEFGH');
      expect(context?.currentPrice).toBe(29.99);
      expect(context?.lastPurchasePrice).toBe(24.99);
      expect(context?.priceDifference).toBe(5);
    });
  });
});

describe('AmazonProductService with API config', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('API calls', () => {
    it('calls Amazon API on cache miss', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      mockDb.limit.mockResolvedValueOnce([]); // Cache miss

      // Mock successful API response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            ItemsResult: {
              Items: [
                {
                  ASIN: 'B0ABCDEFGH',
                  DetailPageURL: 'https://amazon.com/dp/B0ABCDEFGH',
                  ItemInfo: {
                    Title: { DisplayValue: 'Test Product' },
                    ByLineInfo: { Brand: { DisplayValue: 'Test Brand' } },
                  },
                  Offers: {
                    Listings: [
                      {
                        Price: { Amount: 29.99, Currency: 'USD' },
                        DeliveryInfo: { IsPrimeEligible: true },
                        Availability: { Message: 'In Stock' },
                      },
                    ],
                  },
                },
              ],
            },
          }),
      });

      const service = new AmazonProductService(mockDb, {
        accessKey: 'test-access-key',
        secretKey: 'test-secret-key',
        partnerTag: 'test-tag-20',
        region: 'us-east-1',
        timeoutMs: 5000,
      });

      const result = await service.lookupByAsin('B0ABCDEFGH');

      expect(result.success).toBe(true);
      expect(result.cached).toBe(false);
      expect(result.product?.asin).toBe('B0ABCDEFGH');
      expect(result.product?.title).toBe('Test Product');
      expect(result.product?.currentPrice).toBe(29.99);
      expect(result.product?.isPrime).toBe(true);
    });

    it('handles API error gracefully', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      mockDb.limit.mockResolvedValueOnce([]); // Cache miss

      // Mock failed API response
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: () => Promise.resolve('Internal Server Error'),
      });

      const service = new AmazonProductService(mockDb, {
        accessKey: 'test-access-key',
        secretKey: 'test-secret-key',
        partnerTag: 'test-tag-20',
        region: 'us-east-1',
      });

      const result = await service.lookupByAsin('B0ABCDEFGH');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Amazon API error');
    });

    it('handles API timeout', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      mockDb.limit.mockResolvedValueOnce([]); // Cache miss

      // Mock timeout
      const abortError = new Error('Aborted');
      abortError.name = 'AbortError';
      mockFetch.mockRejectedValueOnce(abortError);

      const service = new AmazonProductService(mockDb, {
        accessKey: 'test-access-key',
        secretKey: 'test-secret-key',
        partnerTag: 'test-tag-20',
        region: 'us-east-1',
      });

      const result = await service.lookupByAsin('B0ABCDEFGH');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Request timeout');
    });

    it('applies rate limiting after failures', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;
      mockDb.limit.mockResolvedValue([]); // Always cache miss

      // Mock failures
      mockFetch.mockRejectedValue(new Error('Network error'));

      const service = new AmazonProductService(mockDb, {
        accessKey: 'test-access-key',
        secretKey: 'test-secret-key',
        partnerTag: 'test-tag-20',
        region: 'us-east-1',
      });

      // Make 3 failed requests (threshold is 3)
      for (let i = 0; i < 3; i++) {
        await service.lookupByAsin('B0ABCDEFGH');
      }

      const status = service.getRateLimitStatus();

      expect(status.isLimited).toBe(true);
      expect(status.failures).toBe(3);
      expect(status.backoffEndsAt).not.toBeNull();

      // 4th request should be rate-limited without making an API call
      const result = await service.lookupByAsin('B0ABCDEFGH');
      expect(result.success).toBe(false);
      expect(result.error).toContain('Rate limited');

      // Failure count should still be 3 since no API call was made
      expect(service.getRateLimitStatus().failures).toBe(3);
    });
  });

  describe('search', () => {
    it('searches Amazon products by keyword', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            SearchResult: {
              Items: [
                {
                  ASIN: 'B0ABCDEFGH',
                  DetailPageURL: 'https://amazon.com/dp/B0ABCDEFGH',
                  ItemInfo: { Title: { DisplayValue: 'Product 1' } },
                  Offers: { Listings: [{ Price: { Amount: 19.99, Currency: 'USD' } }] },
                },
                {
                  ASIN: 'B0IJKLMNOP',
                  DetailPageURL: 'https://amazon.com/dp/B0IJKLMNOP',
                  ItemInfo: { Title: { DisplayValue: 'Product 2' } },
                  Offers: { Listings: [{ Price: { Amount: 29.99, Currency: 'USD' } }] },
                },
              ],
              TotalResultCount: 100,
            },
          }),
      });

      const service = new AmazonProductService(mockDb, {
        accessKey: 'test-access-key',
        secretKey: 'test-secret-key',
        partnerTag: 'test-tag-20',
        region: 'us-east-1',
      });

      const result = await service.search({ keywords: 'test product' });

      expect(result.success).toBe(true);
      expect(result.products.length).toBe(2);
      expect(result.totalResults).toBe(100);
    });

    it('returns empty results for no matches', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mockDb = createMockDb() as any;

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            SearchResult: {
              Items: [],
              TotalResultCount: 0,
            },
          }),
      });

      const service = new AmazonProductService(mockDb, {
        accessKey: 'test-access-key',
        secretKey: 'test-secret-key',
        partnerTag: 'test-tag-20',
        region: 'us-east-1',
      });

      const result = await service.search({ keywords: 'nonexistent product xyz' });

      expect(result.success).toBe(true);
      expect(result.products.length).toBe(0);
      expect(result.totalResults).toBe(0);
    });
  });
});
