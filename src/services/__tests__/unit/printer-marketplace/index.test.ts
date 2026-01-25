/**
 * PrinterMarketplaceService Tests
 * HW-INT-001: Label printer marketplace - Brother, DYMO, Rollo affiliate
 */

import { PrinterMarketplaceService } from '@/services/printer-marketplace';
import { Database } from '@/db/client';

// Mock the database
const mockDb = {} as Database;

describe('PrinterMarketplaceService', () => {
  let service: PrinterMarketplaceService;

  beforeEach(() => {
    service = new PrinterMarketplaceService(mockDb);
  });

  describe('getProducts', () => {
    it('should return all products when no filters applied', async () => {
      const products = await service.getProducts();
      expect(products.length).toBeGreaterThan(0);
      expect(products.every((p) => p.id && p.brand && p.model)).toBe(true);
    });

    it('should filter by brand', async () => {
      const brotherProducts = await service.getProducts({ brand: 'Brother' });
      expect(brotherProducts.every((p) => p.brand === 'Brother')).toBe(true);

      const dymoProducts = await service.getProducts({ brand: 'DYMO' });
      expect(dymoProducts.every((p) => p.brand === 'DYMO')).toBe(true);

      const rolloProducts = await service.getProducts({ brand: 'Rollo' });
      expect(rolloProducts.every((p) => p.brand === 'Rollo')).toBe(true);
    });

    it('should filter by use case', async () => {
      const homeProducts = await service.getProducts({ useCase: 'home' });
      expect(homeProducts.every((p) => p.useCases.includes('home'))).toBe(true);

      const warehouseProducts = await service.getProducts({ useCase: 'warehouse' });
      expect(warehouseProducts.every((p) => p.useCases.includes('warehouse'))).toBe(true);
    });

    it('should filter by connection type', async () => {
      const bluetoothProducts = await service.getProducts({ connectionType: 'bluetooth' });
      expect(bluetoothProducts.every((p) => p.connectionTypes.includes('bluetooth'))).toBe(true);

      const wifiProducts = await service.getProducts({ connectionType: 'wifi' });
      expect(wifiProducts.every((p) => p.connectionTypes.includes('wifi'))).toBe(true);
    });

    it('should filter by max price', async () => {
      const cheapProducts = await service.getProducts({ maxPrice: 150 });
      expect(cheapProducts.every((p) => p.priceUsd <= 150)).toBe(true);
    });

    it('should filter by in stock', async () => {
      const inStockProducts = await service.getProducts({ inStock: true });
      expect(inStockProducts.every((p) => p.inStock === true)).toBe(true);
    });

    it('should combine multiple filters', async () => {
      const filteredProducts = await service.getProducts({
        brand: 'Brother',
        useCase: 'home',
        maxPrice: 200,
      });

      expect(
        filteredProducts.every(
          (p) => p.brand === 'Brother' && p.useCases.includes('home') && p.priceUsd <= 200
        )
      ).toBe(true);
    });

    it('should sort products by rating (highest first)', async () => {
      const products = await service.getProducts();

      for (let i = 1; i < products.length; i++) {
        expect(products[i - 1].rating).toBeGreaterThanOrEqual(products[i].rating);
      }
    });
  });

  describe('getProductById', () => {
    it('should return product when found', async () => {
      const product = await service.getProductById('brother-ql-820nwb');
      expect(product).not.toBeNull();
      expect(product?.brand).toBe('Brother');
      expect(product?.model).toBe('QL-820NWB');
    });

    it('should return null for non-existent product', async () => {
      const product = await service.getProductById('non-existent-id');
      expect(product).toBeNull();
    });
  });

  describe('getRecommendations', () => {
    it('should return recommendations with match scores', async () => {
      const recommendations = await service.getRecommendations('home');
      expect(recommendations.length).toBeGreaterThan(0);
      expect(recommendations.every((r) => r.matchScore > 0 && r.reason)).toBe(true);
    });

    it('should prioritize Bluetooth for mobile use case', async () => {
      const recommendations = await service.getRecommendations('mobile');
      const topRec = recommendations[0];

      // Top recommendation for mobile should have bluetooth
      expect(topRec.printer.connectionTypes.includes('bluetooth')).toBe(true);
    });

    it('should sort recommendations by match score (highest first)', async () => {
      const recommendations = await service.getRecommendations('all');

      for (let i = 1; i < recommendations.length; i++) {
        expect(recommendations[i - 1].matchScore).toBeGreaterThanOrEqual(
          recommendations[i].matchScore
        );
      }
    });

    it('should return all products for "all" use case', async () => {
      const recommendations = await service.getRecommendations('all');
      const allProducts = await service.getProducts();

      expect(recommendations.length).toBe(allProducts.length);
    });
  });

  describe('getLabelSupplies', () => {
    it('should return all supplies when no printer filter', async () => {
      const supplies = await service.getLabelSupplies();
      expect(supplies.length).toBeGreaterThan(0);
    });

    it('should filter supplies by compatible printer', async () => {
      const supplies = await service.getLabelSupplies('brother-ql-820nwb');
      expect(supplies.every((s) => s.compatiblePrinters.includes('brother-ql-820nwb'))).toBe(true);
    });

    it('should return empty array for printer with no supplies', async () => {
      const supplies = await service.getLabelSupplies('non-existent-printer');
      expect(supplies).toEqual([]);
    });
  });

  describe('getLabelSupplyById', () => {
    it('should return supply when found', async () => {
      const supply = await service.getLabelSupplyById('brother-dk-2205');
      expect(supply).not.toBeNull();
      expect(supply?.brand).toBe('Brother');
    });

    it('should return null for non-existent supply', async () => {
      const supply = await service.getLabelSupplyById('non-existent-id');
      expect(supply).toBeNull();
    });
  });

  describe('getSetupGuideUrl', () => {
    it('should return URL for valid printer', async () => {
      const url = await service.getSetupGuideUrl('brother-ql-820nwb');
      expect(url).toBeTruthy();
      expect(url).toContain('brother');
    });

    it('should return null for invalid printer', async () => {
      const url = await service.getSetupGuideUrl('non-existent');
      expect(url).toBeNull();
    });
  });

  describe('getTroubleshootingUrl', () => {
    it('should return URL for valid printer', async () => {
      const url = await service.getTroubleshootingUrl('dymo-lw-550');
      expect(url).toBeTruthy();
      expect(url).toContain('dymo');
    });

    it('should return null for invalid printer', async () => {
      const url = await service.getTroubleshootingUrl('non-existent');
      expect(url).toBeNull();
    });
  });

  describe('getTroubleshootingResources', () => {
    it('should return resources for all brands', async () => {
      const resources = await service.getTroubleshootingResources();
      expect(resources.length).toBeGreaterThan(0);

      const brands = resources.map((r) => r.brand);
      expect(brands).toContain('Brother');
      expect(brands).toContain('DYMO');
      expect(brands).toContain('Rollo');
    });

    it('should include URL and description for each resource', async () => {
      const resources = await service.getTroubleshootingResources();
      expect(resources.every((r) => r.url && r.description)).toBe(true);
    });
  });

  describe('generateAffiliateLink', () => {
    it('should generate tracked affiliate link for valid product', async () => {
      const result = await service.generateAffiliateLink('brother-ql-820nwb', {
        userId: 'test-user',
        sourceType: 'test',
        placement: 'unit_test',
      });

      expect(result).not.toBeNull();
      expect(result?.url).toContain('tracking_id');
      expect(result?.url).toContain('utm_source=possessions');
      expect(result?.trackingId).toBeTruthy();
    });

    it('should return null for invalid product', async () => {
      const result = await service.generateAffiliateLink('non-existent', {
        userId: 'test-user',
        sourceType: 'test',
      });

      expect(result).toBeNull();
    });

    it('should include placement in URL when provided', async () => {
      const result = await service.generateAffiliateLink('brother-ql-820nwb', {
        userId: 'test-user',
        sourceType: 'test',
        placement: 'recommendation',
      });

      expect(result?.url).toContain('placement=recommendation');
    });
  });

  describe('trackClick', () => {
    it('should track click for valid product', async () => {
      const result = await service.trackClick('brother-ql-820nwb', {
        userId: 'test-user',
        sourceType: 'test',
      });

      expect(result.success).toBe(true);
      expect(result.clickId).toBeTruthy();
    });

    it('should return error for invalid product', async () => {
      const result = await service.trackClick('non-existent', {
        userId: 'test-user',
        sourceType: 'test',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Product not found');
    });
  });

  describe('recordConversion', () => {
    it('should record conversion successfully', async () => {
      const result = await service.recordConversion('click-123', 'order-456', 229.99);

      expect(result.success).toBe(true);
    });
  });

  describe('getAnalytics', () => {
    it('should return analytics summary', async () => {
      const analytics = await service.getAnalytics();

      expect(analytics.totalProducts).toBeGreaterThan(0);
      expect(analytics.productsByBrand).toBeDefined();
      expect(analytics.productsByBrand['Brother']).toBeGreaterThan(0);
      expect(analytics.productsByBrand['DYMO']).toBeGreaterThan(0);
      expect(analytics.productsByBrand['Rollo']).toBeGreaterThan(0);
      expect(analytics.averagePrice).toBeGreaterThan(0);
      expect(analytics.bluetoothEnabled).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Product Data Integrity', () => {
    it('should have valid price for all products', async () => {
      const products = await service.getProducts();
      expect(products.every((p) => p.priceUsd > 0)).toBe(true);
    });

    it('should have valid rating for all products', async () => {
      const products = await service.getProducts();
      expect(products.every((p) => p.rating >= 0 && p.rating <= 5)).toBe(true);
    });

    it('should have at least one connection type for all products', async () => {
      const products = await service.getProducts();
      expect(products.every((p) => p.connectionTypes.length > 0)).toBe(true);
    });

    it('should have at least one use case for all products', async () => {
      const products = await service.getProducts();
      expect(products.every((p) => p.useCases.length > 0)).toBe(true);
    });

    it('should have affiliate URL for all products', async () => {
      const products = await service.getProducts();
      expect(products.every((p) => p.affiliateUrl.startsWith('https://'))).toBe(true);
    });

    it('should have setup guide URL for all products', async () => {
      const products = await service.getProducts();
      expect(products.every((p) => p.setupGuideUrl.startsWith('https://'))).toBe(true);
    });

    it('should have troubleshooting URL for all products', async () => {
      const products = await service.getProducts();
      expect(products.every((p) => p.troubleshootingUrl.startsWith('https://'))).toBe(true);
    });
  });

  describe('Label Supply Data Integrity', () => {
    it('should have valid price for all supplies', async () => {
      const supplies = await service.getLabelSupplies();
      expect(supplies.every((s) => s.priceUsd > 0)).toBe(true);
    });

    it('should have affiliate URL for all supplies', async () => {
      const supplies = await service.getLabelSupplies();
      expect(supplies.every((s) => s.affiliateUrl.startsWith('https://'))).toBe(true);
    });

    it('should have compatible printers for all supplies', async () => {
      const supplies = await service.getLabelSupplies();
      expect(supplies.every((s) => s.compatiblePrinters.length > 0)).toBe(true);
    });
  });
});
