/**
 * ProductLookupService Unit Tests
 * PROD-INT-001: Product database enrichment - UPC lookup services
 *
 * Tests cover:
 * - Product lookup with multiple API sources
 * - Database caching
 * - Rate limiting with exponential backoff
 * - Fallback behavior
 * - Cache statistics and cleanup
 */

import { ProductLookupService } from '@/services/product-lookup';
import type { ProductInfo } from '@/services/barcode';

// Mock fetch globally
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
  logWarning: jest.fn(),
}));

// Mock database with proper method chaining
const createMockDb = () => {
  // Store resolved values for different query patterns
  let selectFromResult: unknown[] = [];
  let selectFromWhereResult: unknown[] = [];
  let selectFromWhereLimitResult: unknown[] = [];
  let selectFromGroupByResult: unknown[] = [];
  let deleteWhereReturningResult: unknown[] = [];

  // Track all method calls for assertions
  const methodCalls: Record<string, unknown[][]> = {};

  const methods = ['select', 'from', 'where', 'limit', 'groupBy', 'insert', 'values', 'onConflictDoUpdate', 'update', 'set', 'delete', 'returning'];
  methods.forEach((m) => (methodCalls[m] = []));

  // Create a chainable object that tracks query path
  const createQueryChain = (path: string[] = []): Record<string, unknown> => {
    const chain: Record<string, unknown> = {};

    chain.then = (resolve: (value: unknown) => void) => {
      const pathStr = path.join('.');

      if (pathStr === 'select.from') {
        return Promise.resolve(selectFromResult).then(resolve);
      }
      if (pathStr === 'select.from.where') {
        return Promise.resolve(selectFromWhereResult).then(resolve);
      }
      if (pathStr === 'select.from.where.limit') {
        return Promise.resolve(selectFromWhereLimitResult).then(resolve);
      }
      if (pathStr === 'select.from.groupBy') {
        return Promise.resolve(selectFromGroupByResult).then(resolve);
      }
      if (pathStr === 'delete.where.returning') {
        return Promise.resolve(deleteWhereReturningResult).then(resolve);
      }
      if (pathStr.startsWith('insert.values')) {
        return Promise.resolve({}).then(resolve);
      }
      if (pathStr.startsWith('update.set')) {
        return Promise.resolve({}).then(resolve);
      }

      return Promise.resolve([]).then(resolve);
    };

    // Chain methods
    methods.forEach((method) => {
      chain[method] = (...args: unknown[]) => {
        methodCalls[method].push(args);
        return createQueryChain([...path, method]);
      };
    });

    return chain;
  };

  // Create mock functions that delegate to the chain
  const mockDb: Record<string, jest.Mock | ((result: unknown[]) => void)> = {};

  methods.forEach((method) => {
    const mock = jest.fn((...args: unknown[]) => {
      methodCalls[method].push(args);
      return createQueryChain([method]);
    });
    mockDb[method] = mock;
  });

  // Helper methods to set expected results
  mockDb._setSelectFromResult = (result: unknown[]) => {
    selectFromResult = result;
  };
  mockDb._setSelectFromWhereResult = (result: unknown[]) => {
    selectFromWhereResult = result;
  };
  mockDb._setSelectFromWhereLimitResult = (result: unknown[]) => {
    selectFromWhereLimitResult = result;
  };
  mockDb._setSelectFromGroupByResult = (result: unknown[]) => {
    selectFromGroupByResult = result;
  };
  mockDb._setDeleteWhereReturningResult = (result: unknown[]) => {
    deleteWhereReturningResult = result;
  };

  return mockDb;
};

let mockDb: ReturnType<typeof createMockDb>;

describe('ProductLookupService', () => {
  let service: ProductLookupService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockDb = createMockDb();

    service = new ProductLookupService(mockDb as never, {
      timeoutMs: 2000,
      barcodeLookupApiKey: 'test-api-key',
    });
  });

  describe('lookupProduct', () => {
    it('should return error for invalid barcode format', async () => {
      const result = await service.lookupProduct('123');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid barcode format');
      expect(result.lookupTimeMs).toBeGreaterThanOrEqual(0);
    });

    it('should return error for empty barcode', async () => {
      const result = await service.lookupProduct('');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid barcode format');
    });

    it('should return cached result if available', async () => {
      const cachedProduct = {
        id: 'test-id',
        barcode: '012345678905',
        name: 'Cached Product',
        brand: 'Cached Brand',
        category: 'Electronics',
        source: 'openfoodfacts',
        confidence: 0.9,
        hitCount: 5,
        expiresAt: new Date(Date.now() + 86400000), // 1 day in future
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockDb._setSelectFromWhereLimitResult([cachedProduct]);

      const result = await service.lookupProduct('012345678905');

      expect(result.success).toBe(true);
      expect(result.product?.name).toBe('Cached Product');
      expect(result.product?.source).toBe('openfoodfacts_cached');
      expect(mockFetch).not.toHaveBeenCalled(); // Should not call API
    });

    it('should skip expired cache entries', async () => {
      const expiredProduct = {
        id: 'test-id',
        barcode: '012345678905',
        name: 'Expired Product',
        source: 'openfoodfacts',
        confidence: 0.9,
        expiresAt: new Date(Date.now() - 86400000), // 1 day in past
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // First call returns expired entry
      mockDb._setSelectFromWhereLimitResult([expiredProduct]);

      // Mock Open Food Facts success
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            status: 1,
            product: {
              product_name: 'Fresh Product',
              brands: 'Fresh Brand',
            },
          }),
      });

      const result = await service.lookupProduct('012345678905');

      expect(result.success).toBe(true);
      expect(result.product?.name).toBe('Fresh Product');
      expect(mockFetch).toHaveBeenCalled();
    });

    it('should query Open Food Facts first', async () => {
      const mockProduct = {
        status: 1,
        product: {
          product_name: 'Test Product',
          brands: 'Test Brand',
          categories: 'beverages',
          categories_tags: ['en:beverages'],
          image_url: 'https://example.com/image.jpg',
        },
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockProduct),
      });

      const result = await service.lookupProduct('012345678905');

      expect(result.success).toBe(true);
      expect(result.product?.name).toBe('Test Product');
      expect(result.product?.brand).toBe('Test Brand');
      expect(result.product?.source).toBe('openfoodfacts');
      expect(result.product?.confidence).toBe(0.9);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('openfoodfacts.org'),
        expect.any(Object)
      );
    });

    it('should fall back to UPC Item DB when Open Food Facts returns no product', async () => {
      // Open Food Facts - not found
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ status: 0 }),
      });

      // UPC Item DB - found
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            code: 'OK',
            items: [
              {
                title: 'UPC Product',
                brand: 'UPC Brand',
                category: 'Electronics',
                lowest_recorded_price: '19.99',
              },
            ],
          }),
      });

      const result = await service.lookupProduct('012345678905');

      expect(result.success).toBe(true);
      expect(result.product?.name).toBe('UPC Product');
      expect(result.product?.source).toBe('upcitemdb');
      expect(result.product?.estimatedValue).toBe(19.99);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('should fall back to Barcode Lookup when other sources fail', async () => {
      // Open Food Facts - not found
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ status: 0 }),
      });

      // UPC Item DB - not found
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ code: 'OK', items: [] }),
      });

      // Barcode Lookup - found
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            products: [
              {
                title: 'Barcode Product',
                brand: 'Barcode Brand',
                category: 'Electronics',
                stores: [{ price: '29.99' }],
              },
            ],
          }),
      });

      const result = await service.lookupProduct('012345678905');

      expect(result.success).toBe(true);
      expect(result.product?.name).toBe('Barcode Product');
      expect(result.product?.source).toBe('barcodelookup');
      expect(result.product?.confidence).toBe(0.8);
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });

    it('should return not found when all APIs fail', async () => {
      // Open Food Facts - not found
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ status: 0 }),
      });

      // UPC Item DB - not found
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ code: 'OK', items: [] }),
      });

      // Barcode Lookup - not found
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ products: [] }),
      });

      const result = await service.lookupProduct('012345678905');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Product not found in database');
    });

    it('should handle network errors gracefully', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));
      mockFetch.mockRejectedValueOnce(new Error('Network error'));
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      const result = await service.lookupProduct('012345678905');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Product not found in database');
    });

    it('should handle API errors gracefully', async () => {
      mockFetch.mockResolvedValueOnce({ ok: false, status: 500 });
      mockFetch.mockResolvedValueOnce({ ok: false, status: 500 });
      mockFetch.mockResolvedValueOnce({ ok: false, status: 500 });

      const result = await service.lookupProduct('012345678905');

      expect(result.success).toBe(false);
    });

    it('should cache successful lookups', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            status: 1,
            product: {
              product_name: 'Product to Cache',
              brands: 'Brand',
            },
          }),
      });

      await service.lookupProduct('012345678905');

      // Verify insert was called (caching happened)
      expect(mockDb.insert).toHaveBeenCalled();
    });

    it('should map Open Food Facts categories correctly', async () => {
      const mockProduct = {
        status: 1,
        product: {
          product_name: 'Soda',
          categories_tags: ['en:sodas', 'en:beverages'],
        },
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockProduct),
      });

      const result = await service.lookupProduct('012345678905');

      expect(result.success).toBe(true);
      expect(result.product?.category).toBe('Food & Beverages');
      expect(result.product?.subCategory).toBe('Soft Drinks');
    });

    it('should map UPC Item DB categories correctly', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ status: 0 }),
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            code: 'OK',
            items: [
              {
                title: 'Headphones',
                category: 'Cell phones & accessories',
              },
            ],
          }),
      });

      const result = await service.lookupProduct('012345678905');

      expect(result.success).toBe(true);
      expect(result.product?.category).toBe('Electronics');
      expect(result.product?.subCategory).toBe('Mobile Phones');
    });

    it('should include product image URL when available', async () => {
      const mockProduct = {
        status: 1,
        product: {
          product_name: 'Test Product',
          image_url: 'https://example.com/product.jpg',
        },
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockProduct),
      });

      const result = await service.lookupProduct('012345678905');

      expect(result.success).toBe(true);
      expect(result.product?.imageUrl).toBe('https://example.com/product.jpg');
    });

    it('should track lookup time', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ status: 0 }),
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ code: 'OK', items: [] }),
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ products: [] }),
      });

      const result = await service.lookupProduct('012345678905');

      expect(result.lookupTimeMs).toBeGreaterThanOrEqual(0);
    });
  });

  describe('rate limiting', () => {
    it('should apply exponential backoff after consecutive failures', async () => {
      // First 3 failures don't trigger backoff
      for (let i = 0; i < 3; i++) {
        mockFetch.mockRejectedValueOnce(new Error('Network error'));
        mockFetch.mockRejectedValueOnce(new Error('Network error'));
        mockFetch.mockRejectedValueOnce(new Error('Network error'));
        await service.lookupProduct('012345678905');
        jest.clearAllMocks();
        // Reset mockDb for next iteration (no cache hit)
        mockDb = createMockDb();
      }

      // After 3 failures per API, they should be in backoff
      const status = service.getRateLimitStatus();
      expect(Object.values(status).some((s) => s.failures >= 3)).toBe(true);
    });

    it('should provide rate limit status', () => {
      const status = service.getRateLimitStatus();

      expect(status).toHaveProperty('openfoodfacts');
      expect(status).toHaveProperty('upcitemdb');
      expect(status).toHaveProperty('barcodelookup');
      expect(status.openfoodfacts).toHaveProperty('isLimited');
      expect(status.openfoodfacts).toHaveProperty('failures');
    });
  });

  describe('enrichItemFromBarcode', () => {
    it('should return product info on successful lookup', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            status: 1,
            product: {
              product_name: 'Test Product',
              brands: 'Test Brand',
            },
          }),
      });

      const product = await service.enrichItemFromBarcode('012345678905');

      expect(product).not.toBeNull();
      expect(product?.name).toBe('Test Product');
    });

    it('should return null on failed lookup', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ status: 0 }),
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ code: 'OK', items: [] }),
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ products: [] }),
      });

      const product = await service.enrichItemFromBarcode('012345678905');

      expect(product).toBeNull();
    });
  });

  describe('isCached', () => {
    it('should return true for cached barcode', async () => {
      mockDb._setSelectFromWhereLimitResult([
        {
          barcode: '012345678905',
          name: 'Cached Product',
          expiresAt: new Date(Date.now() + 86400000),
        },
      ]);

      const result = await service.isCached('012345678905');

      expect(result).toBe(true);
    });

    it('should return false for non-cached barcode', async () => {
      mockDb._setSelectFromWhereLimitResult([]);

      const result = await service.isCached('012345678905');

      expect(result).toBe(false);
    });
  });

  describe('cacheProduct', () => {
    it('should insert new product into cache', async () => {
      const product: ProductInfo = {
        barcode: '012345678905',
        name: 'Test Product',
        brand: 'Test Brand',
        category: 'Electronics',
        source: 'manual',
        confidence: 0.7,
      };

      await service.cacheProduct(product);

      // Verify insert was called (caching initiated)
      expect(mockDb.insert).toHaveBeenCalled();
    });
  });

  describe('getCacheStats', () => {
    it('should return cache statistics', async () => {
      // Set up mock results for getCacheStats queries
      // 1. Total count: select().from()
      mockDb._setSelectFromResult([{ count: 100 }]);
      // 2. Expired count: select().from().where()
      mockDb._setSelectFromWhereResult([{ count: 5 }]);
      // 3. By source: select().from().groupBy()
      mockDb._setSelectFromGroupByResult([
        { source: 'openfoodfacts', count: 60 },
        { source: 'upcitemdb', count: 30 },
        { source: 'barcodelookup', count: 10 },
      ]);

      const stats = await service.getCacheStats();

      expect(stats).toHaveProperty('totalEntries', 100);
      expect(stats).toHaveProperty('expiredEntries', 5);
      expect(stats).toHaveProperty('entriesBySource');
      expect(stats.entriesBySource).toEqual({
        openfoodfacts: 60,
        upcitemdb: 30,
        barcodelookup: 10,
      });
    });
  });

  describe('cleanupExpiredCache', () => {
    it('should delete expired entries', async () => {
      // Mock returning 10 deleted entries
      mockDb._setDeleteWhereReturningResult([
        { id: '1' },
        { id: '2' },
        { id: '3' },
        { id: '4' },
        { id: '5' },
        { id: '6' },
        { id: '7' },
        { id: '8' },
        { id: '9' },
        { id: '10' },
      ]);

      const count = await service.cleanupExpiredCache();

      expect(mockDb.delete).toHaveBeenCalled();
      expect(count).toBe(10);
    });
  });

  describe('without Barcode Lookup API key', () => {
    it('should skip Barcode Lookup API when no key configured', async () => {
      const serviceWithoutKey = new ProductLookupService(mockDb as never, {
        timeoutMs: 2000,
        // No API key
      });

      // Open Food Facts - not found
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ status: 0 }),
      });

      // UPC Item DB - not found
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ code: 'OK', items: [] }),
      });

      // Barcode Lookup should be skipped (returns error)

      const result = await serviceWithoutKey.lookupProduct('012345678905');

      expect(result.success).toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(2); // Only OFF and UPC
    });
  });
});

describe('getProductLookupService singleton', () => {
  it('should return the same instance for same database', async () => {
    const productLookup = await import('@/services/product-lookup');
    const instance1 = productLookup.getProductLookupService(mockDb as never);
    const instance2 = productLookup.getProductLookupService(mockDb as never);

    expect(instance1).toBe(instance2);
  });
});
