/**
 * Barcode Service Unit Tests
 * CAP-002: Barcode scanning - Product lookup from UPC/EAN
 *
 * Tests cover:
 * - Barcode normalization
 * - Barcode format detection
 * - Barcode checksum validation
 * - Product lookup with timeout handling
 * - API response parsing
 */

import {
  BarcodeService,
  normalizeBarcode,
  detectBarcodeFormat,
  validateBarcodeChecksum,
} from '@/services/barcode';

// Mock fetch globally
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
  logWarning: jest.fn(),
}));

describe('Barcode Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('normalizeBarcode', () => {
    it('should remove non-numeric characters', () => {
      // 13 digits starting with 0 gets converted to 12 digits
      expect(normalizeBarcode('012-345-678-901-2')).toBe('123456789012');
      expect(normalizeBarcode('abc123def')).toBe('123');
    });

    it('should convert EAN-13 with leading zero to UPC-A', () => {
      // EAN-13 starting with 0 is a US product (UPC-A with leading zero)
      expect(normalizeBarcode('0123456789012')).toBe('123456789012');
    });

    it('should keep EAN-13 not starting with zero', () => {
      expect(normalizeBarcode('5901234123457')).toBe('5901234123457');
    });

    it('should return UPC-A unchanged', () => {
      expect(normalizeBarcode('012345678912')).toBe('012345678912');
    });

    it('should handle empty string', () => {
      expect(normalizeBarcode('')).toBe('');
    });
  });

  describe('detectBarcodeFormat', () => {
    it('should detect UPC-A (12 digits)', () => {
      expect(detectBarcodeFormat('012345678912')).toBe('UPC_A');
    });

    it('should detect EAN-13 (13 digits)', () => {
      expect(detectBarcodeFormat('5901234123457')).toBe('EAN_13');
    });

    it('should detect EAN-8 (8 digits not starting with 0)', () => {
      expect(detectBarcodeFormat('12345678')).toBe('EAN_8');
    });

    it('should detect UPC-E (8 digits starting with 0)', () => {
      expect(detectBarcodeFormat('01234565')).toBe('UPC_E');
    });

    it('should detect CODE_39 for short alphanumeric codes', () => {
      expect(detectBarcodeFormat('ABC123')).toBe('CODE_39');
    });

    it('should detect CODE_128 for longer alphanumeric codes', () => {
      expect(detectBarcodeFormat('ABCDEFGHIJKLMNOPQRSTUVWXYZ')).toBe('CODE_128');
    });

    it('should return UNKNOWN for invalid formats', () => {
      expect(detectBarcodeFormat('abc-def')).toBe('UNKNOWN');
      expect(detectBarcodeFormat('')).toBe('UNKNOWN');
    });
  });

  describe('validateBarcodeChecksum', () => {
    it('should validate correct UPC-A checksums', () => {
      // Real UPC-A codes with valid checksums
      expect(validateBarcodeChecksum('012345678905')).toBe(true);
      expect(validateBarcodeChecksum('042100005264')).toBe(true);
    });

    it('should reject invalid UPC-A checksums', () => {
      expect(validateBarcodeChecksum('012345678901')).toBe(false);
      expect(validateBarcodeChecksum('012345678902')).toBe(false);
    });

    it('should validate correct EAN-13 checksums', () => {
      // Real EAN-13 codes with valid checksums
      expect(validateBarcodeChecksum('5901234123457')).toBe(true);
      expect(validateBarcodeChecksum('4006381333931')).toBe(true);
    });

    it('should reject invalid EAN-13 checksums', () => {
      expect(validateBarcodeChecksum('5901234123456')).toBe(false);
    });

    it('should return true for formats without checksum validation', () => {
      expect(validateBarcodeChecksum('12345678')).toBe(true);
    });

    it('should return false for non-numeric strings in other formats', () => {
      expect(validateBarcodeChecksum('abc')).toBe(false);
    });
  });

  describe('BarcodeService', () => {
    let service: BarcodeService;

    beforeEach(() => {
      service = new BarcodeService({ timeoutMs: 2000 });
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

      it('should return not found when both APIs fail', async () => {
        // Open Food Facts - not found
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ status: 0 }),
        });

        // UPC Item DB - not found
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              code: 'OK',
              items: [],
            }),
        });

        const result = await service.lookupProduct('012345678905');

        expect(result.success).toBe(false);
        expect(result.error).toBe('Product not found in database');
      });

      it('should handle network errors gracefully', async () => {
        mockFetch.mockRejectedValueOnce(new Error('Network error'));
        mockFetch.mockRejectedValueOnce(new Error('Network error'));

        const result = await service.lookupProduct('012345678905');

        expect(result.success).toBe(false);
        expect(result.error).toBe('Product not found in database');
      });

      it('should handle API errors gracefully', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: false,
          status: 500,
        });
        mockFetch.mockResolvedValueOnce({
          ok: false,
          status: 500,
        });

        const result = await service.lookupProduct('012345678905');

        expect(result.success).toBe(false);
      });

      it('should handle timeout', async () => {
        // Create a service with very short timeout
        const fastService = new BarcodeService({ timeoutMs: 10 });

        // Mock AbortError when signal is aborted
        mockFetch.mockImplementation((_url: string, options: RequestInit) => {
          return new Promise((_resolve, reject) => {
            // Simulate abort
            if (options?.signal) {
              options.signal.addEventListener('abort', () => {
                const error = new Error('Aborted');
                error.name = 'AbortError';
                reject(error);
              });
            }
          });
        });

        const result = await fastService.lookupProduct('012345678905');

        expect(result.success).toBe(false);
      }, 15000);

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
                  category: 'Electronics',
                },
              ],
            }),
        });

        const result = await service.lookupProduct('012345678905');

        expect(result.success).toBe(true);
        expect(result.product?.category).toBe('Electronics');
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

      it('should use image_front_url as fallback', async () => {
        const mockProduct = {
          status: 1,
          product: {
            product_name: 'Test Product',
            image_front_url: 'https://example.com/front.jpg',
          },
        };

        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockProduct),
        });

        const result = await service.lookupProduct('012345678905');

        expect(result.success).toBe(true);
        expect(result.product?.imageUrl).toBe('https://example.com/front.jpg');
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

        const result = await service.lookupProduct('012345678905');

        expect(result.lookupTimeMs).toBeGreaterThanOrEqual(0);
      });
    });
  });

  describe('getBarcodeService singleton', () => {
    it('should return the same instance', async () => {
      const barcode = await import('@/services/barcode');
      const instance1 = barcode.getBarcodeService();
      const instance2 = barcode.getBarcodeService();

      expect(instance1).toBe(instance2);
    });
  });
});
