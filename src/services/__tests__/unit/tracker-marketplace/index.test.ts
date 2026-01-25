/**
 * TrackerMarketplaceService Tests
 * HW-INT-002: Bluetooth tracker marketplace - AirTag, Tile affiliate
 */
import { TrackerMarketplaceService } from '@/services/tracker-marketplace';
import type { ContainerContext, TrackerUseCase } from '@/services/tracker-marketplace';

// Mock database
const mockDb = {
  query: {},
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  insert: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  returning: jest.fn(),
};

// Mock IntegrationService
jest.mock('@/services/integration', () => ({
  IntegrationService: jest.fn().mockImplementation(() => ({
    getPartner: jest.fn().mockResolvedValue(null),
    trackClick: jest.fn().mockResolvedValue({ id: 'click-1' }),
  })),
}));

// Mock error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
  logWarning: jest.fn(),
}));

describe('TrackerMarketplaceService', () => {
  let service: TrackerMarketplaceService;

  beforeEach(() => {
    jest.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new TrackerMarketplaceService(mockDb as any);
  });

  // ============================================
  // Product Catalog Tests
  // ============================================

  describe('getProducts', () => {
    it('returns all products when no filters provided', async () => {
      const products = await service.getProducts();
      expect(products.length).toBeGreaterThan(0);
      expect(products[0]).toHaveProperty('id');
      expect(products[0]).toHaveProperty('brand');
      expect(products[0]).toHaveProperty('affiliateUrl');
    });

    it('filters by brand correctly', async () => {
      const appleProducts = await service.getProducts({ brand: 'Apple' });
      expect(appleProducts.every((p) => p.brand === 'Apple')).toBe(true);

      const tileProducts = await service.getProducts({ brand: 'Tile' });
      expect(tileProducts.every((p) => p.brand === 'Tile')).toBe(true);
    });

    it('filters by use case correctly', async () => {
      const movingProducts = await service.getProducts({ useCase: 'moving' });
      expect(movingProducts.every((p) => p.useCases.includes('moving'))).toBe(true);

      const storageProducts = await service.getProducts({ useCase: 'storage' });
      expect(storageProducts.every((p) => p.useCases.includes('storage'))).toBe(true);
    });

    it('filters by max price correctly', async () => {
      const cheapProducts = await service.getProducts({ maxPrice: 30 });
      expect(cheapProducts.every((p) => p.priceUsd <= 30)).toBe(true);
    });

    it('filters for Android platform (excludes Apple)', async () => {
      const androidProducts = await service.getProducts({ platform: 'android' });
      expect(androidProducts.every((p) => p.brand !== 'Apple')).toBe(true);
    });

    it('returns products sorted by rating', async () => {
      const products = await service.getProducts();
      for (let i = 1; i < products.length; i++) {
        expect(products[i].rating).toBeLessThanOrEqual(products[i - 1].rating);
      }
    });

    it('only returns in-stock products when specified', async () => {
      const products = await service.getProducts({ inStock: true });
      expect(products.every((p) => p.inStock === true)).toBe(true);
    });
  });

  describe('getProductById', () => {
    it('returns product when found', async () => {
      const product = await service.getProductById('apple-airtag-1pack');
      expect(product).not.toBeNull();
      expect(product?.id).toBe('apple-airtag-1pack');
      expect(product?.brand).toBe('Apple');
    });

    it('returns null when product not found', async () => {
      const product = await service.getProductById('nonexistent-product');
      expect(product).toBeNull();
    });
  });

  // ============================================
  // Recommendations Tests
  // ============================================

  describe('getRecommendationsForContainer', () => {
    it('returns recommendations for moving context', async () => {
      const context: ContainerContext = { isForMoving: true };
      const recommendations = await service.getRecommendationsForContainer(context);

      expect(recommendations.length).toBeGreaterThan(0);
      expect(recommendations[0]).toHaveProperty('tracker');
      expect(recommendations[0]).toHaveProperty('reason');
      expect(recommendations[0]).toHaveProperty('matchScore');
      expect(recommendations[0]).toHaveProperty('useCaseBenefit');
    });

    it('returns recommendations for storage context', async () => {
      const context: ContainerContext = { isForStorage: true };
      const recommendations = await service.getRecommendationsForContainer(context);

      expect(recommendations.length).toBeGreaterThan(0);
      // Storage recommendations should mention long battery or storage
      const hasStorageRecommendation = recommendations.some(
        (r) =>
          r.reason.toLowerCase().includes('storage') ||
          r.reason.toLowerCase().includes('battery')
      );
      expect(hasStorageRecommendation).toBe(true);
    });

    it('returns recommendations for valuables context', async () => {
      const context: ContainerContext = { hasValuables: true };
      const recommendations = await service.getRecommendationsForContainer(context);

      expect(recommendations.length).toBeGreaterThan(0);
    });

    it('filters recommendations for Android users', async () => {
      const context: ContainerContext = { isForMoving: true };
      const recommendations = await service.getRecommendationsForContainer(context, 'android');

      // Should not include Apple AirTags for Android users
      const hasApple = recommendations.some((r) => r.tracker.brand === 'Apple');
      expect(hasApple).toBe(false);
    });

    it('boosts Apple products for iOS users', async () => {
      const context: ContainerContext = { isForMoving: true };
      const iosRecommendations = await service.getRecommendationsForContainer(context, 'ios');
      const unknownRecommendations = await service.getRecommendationsForContainer(
        context,
        'unknown'
      );

      // iOS should have Apple products ranked higher
      const iosAppleIndex = iosRecommendations.findIndex((r) => r.tracker.brand === 'Apple');
      const unknownAppleIndex = unknownRecommendations.findIndex(
        (r) => r.tracker.brand === 'Apple'
      );

      expect(iosAppleIndex).toBeLessThanOrEqual(unknownAppleIndex);
    });

    it('prioritizes 4-pack for moving', async () => {
      const context: ContainerContext = { isForMoving: true };
      const recommendations = await service.getRecommendationsForContainer(context, 'ios');

      const fourPackRec = recommendations.find((r) => r.tracker.id.includes('4pack'));
      const singlePackRec = recommendations.find(
        (r) => r.tracker.id === 'apple-airtag-1pack'
      );

      if (fourPackRec && singlePackRec) {
        expect(fourPackRec.matchScore).toBeGreaterThan(singlePackRec.matchScore);
      }
    });

    it('handles suitcase container type', async () => {
      const context: ContainerContext = { type: 'suitcase' };
      const recommendations = await service.getRecommendationsForContainer(context);

      // Should recommend travel-focused trackers
      const hasTravelRec = recommendations.some(
        (r) =>
          r.tracker.useCases.includes('travel') ||
          r.reason.toLowerCase().includes('travel') ||
          r.reason.toLowerCase().includes('suitcase')
      );
      expect(hasTravelRec).toBe(true);
    });

    it('returns sorted recommendations by match score', async () => {
      const context: ContainerContext = { isForMoving: true };
      const recommendations = await service.getRecommendationsForContainer(context);

      for (let i = 1; i < recommendations.length; i++) {
        expect(recommendations[i].matchScore).toBeLessThanOrEqual(
          recommendations[i - 1].matchScore
        );
      }
    });
  });

  describe('getTopRecommendations', () => {
    it('returns limited recommendations for use case', async () => {
      const recommendations = await service.getTopRecommendations('moving', 3);
      expect(recommendations.length).toBeLessThanOrEqual(3);
    });

    it('defaults to 3 recommendations', async () => {
      const recommendations = await service.getTopRecommendations('storage');
      expect(recommendations.length).toBeLessThanOrEqual(3);
    });
  });

  // ============================================
  // Use Case Explanations Tests
  // ============================================

  describe('getUseCaseExplanation', () => {
    const useCases: TrackerUseCase[] = [
      'moving',
      'storage',
      'travel',
      'daily',
      'valuables',
      'pets',
      'vehicles',
    ];

    useCases.forEach((useCase) => {
      it(`returns explanation for ${useCase} use case`, () => {
        const explanation = service.getUseCaseExplanation(useCase);

        expect(explanation).toHaveProperty('title');
        expect(explanation).toHaveProperty('description');
        expect(explanation).toHaveProperty('benefits');
        expect(explanation).toHaveProperty('tips');
        expect(explanation.benefits.length).toBeGreaterThan(0);
        expect(explanation.tips.length).toBeGreaterThan(0);
      });
    });

    it('moving explanation mentions boxes and trucks', () => {
      const explanation = service.getUseCaseExplanation('moving');
      const allText = [explanation.title, explanation.description, ...explanation.benefits].join(
        ' '
      );
      expect(allText.toLowerCase()).toMatch(/box|truck|move/);
    });

    it('storage explanation mentions long-term and battery', () => {
      const explanation = service.getUseCaseExplanation('storage');
      const allText = [explanation.title, explanation.description, ...explanation.tips].join(' ');
      expect(allText.toLowerCase()).toMatch(/storage|battery|long/);
    });
  });

  // ============================================
  // Pairing Guides Tests
  // ============================================

  describe('getPairingGuide', () => {
    it('returns guide for AirTag', async () => {
      const guide = await service.getPairingGuide('airtag');

      expect(guide.trackerType).toBe('airtag');
      expect(guide.trackerName).toBe('Apple AirTag');
      expect(guide.steps.length).toBeGreaterThan(0);
      expect(guide.requirements.length).toBeGreaterThan(0);
      expect(guide.troubleshootingTips.length).toBeGreaterThan(0);
    });

    it('returns guide for Tile', async () => {
      const guide = await service.getPairingGuide('tile');

      expect(guide.trackerType).toBe('tile');
      expect(guide.trackerName).toBe('Tile Tracker');
      expect(guide.steps.length).toBeGreaterThan(0);
    });

    it('returns guide for SmartTag', async () => {
      const guide = await service.getPairingGuide('smarttag');

      expect(guide.trackerType).toBe('smarttag');
      expect(guide.trackerName).toBe('Samsung SmartTag');
    });

    it('returns guide for Chipolo', async () => {
      const guide = await service.getPairingGuide('chipolo');

      expect(guide.trackerType).toBe('chipolo');
    });

    it('returns guide for unknown tracker type', async () => {
      const guide = await service.getPairingGuide('unknown');

      expect(guide.trackerType).toBe('unknown');
    });

    it('guide steps have required fields', async () => {
      const guide = await service.getPairingGuide('airtag');

      guide.steps.forEach((step) => {
        expect(step).toHaveProperty('stepNumber');
        expect(step).toHaveProperty('title');
        expect(step).toHaveProperty('description');
      });
    });
  });

  describe('getAllPairingGuides', () => {
    it('returns all guides except unknown', async () => {
      const guides = await service.getAllPairingGuides();

      expect(guides.length).toBeGreaterThan(0);
      expect(guides.every((g) => g.trackerType !== 'unknown')).toBe(true);
    });

    it('includes guides for all major tracker types', async () => {
      const guides = await service.getAllPairingGuides();
      const types = guides.map((g) => g.trackerType);

      expect(types).toContain('airtag');
      expect(types).toContain('tile');
      expect(types).toContain('smarttag');
      expect(types).toContain('chipolo');
    });
  });

  // ============================================
  // Premium Upsell Tests
  // ============================================

  describe('getPremiumFeatures', () => {
    it('returns premium features list', () => {
      const features = service.getPremiumFeatures();

      expect(features.length).toBeGreaterThan(0);
      features.forEach((feature) => {
        expect(feature).toHaveProperty('feature');
        expect(feature).toHaveProperty('description');
        expect(feature).toHaveProperty('premiumBenefit');
      });
    });

    it('includes unlimited trackers feature', () => {
      const features = service.getPremiumFeatures();
      const unlimitedFeature = features.find((f) =>
        f.feature.toLowerCase().includes('unlimited')
      );

      expect(unlimitedFeature).toBeDefined();
    });

    it('includes proximity alerts feature', () => {
      const features = service.getPremiumFeatures();
      const alertsFeature = features.find((f) => f.feature.toLowerCase().includes('alert'));

      expect(alertsFeature).toBeDefined();
    });
  });

  describe('shouldShowPremiumUpsell', () => {
    it('does not show for premium users', () => {
      const result = service.shouldShowPremiumUpsell('premium', 10);
      expect(result.show).toBe(false);
    });

    it('shows for free users at tracker limit', () => {
      const result = service.shouldShowPremiumUpsell('free', 3);
      expect(result.show).toBe(true);
      expect(result.reason).toContain('limit');
    });

    it('shows for free users with trackers', () => {
      const result = service.shouldShowPremiumUpsell('free', 1);
      expect(result.show).toBe(true);
    });

    it('shows for personal users with trackers', () => {
      const result = service.shouldShowPremiumUpsell('personal', 2);
      expect(result.show).toBe(true);
    });

    it('does not show for users with no trackers', () => {
      const result = service.shouldShowPremiumUpsell('free', 0);
      expect(result.show).toBe(false);
    });
  });

  // ============================================
  // Affiliate Link Tracking Tests
  // ============================================

  describe('generateAffiliateLink', () => {
    it('generates affiliate link for valid product', async () => {
      const result = await service.generateAffiliateLink('apple-airtag-1pack', {
        userId: 'user-1',
        sourceType: 'test',
        placement: 'test-placement',
      });

      expect(result).not.toBeNull();
      expect(result?.url).toContain('utm_source=possessions');
      expect(result?.url).toContain('utm_campaign=tracker_marketplace');
      expect(result?.url).toContain('tracking_id=');
      expect(result?.trackingId).toMatch(/^tm-/);
    });

    it('includes placement in URL when provided', async () => {
      const result = await service.generateAffiliateLink('apple-airtag-1pack', {
        userId: 'user-1',
        sourceType: 'test',
        placement: 'container_detail',
      });

      expect(result?.url).toContain('placement=container_detail');
    });

    it('returns null for nonexistent product', async () => {
      const result = await service.generateAffiliateLink('nonexistent', {
        userId: 'user-1',
        sourceType: 'test',
      });

      expect(result).toBeNull();
    });
  });

  describe('trackClick', () => {
    it('tracks click for valid product', async () => {
      const result = await service.trackClick('apple-airtag-1pack', {
        userId: 'user-1',
        sourceType: 'test',
        placement: 'marketplace',
      });

      expect(result.success).toBe(true);
      expect(result.clickId).toBeDefined();
      expect(result.clickId).toMatch(/^click-/);
    });

    it('returns error for nonexistent product', async () => {
      const result = await service.trackClick('nonexistent', {
        userId: 'user-1',
        sourceType: 'test',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Product not found');
    });
  });

  describe('recordConversion', () => {
    it('records conversion successfully', async () => {
      const result = await service.recordConversion('click-123', 'order-456', 29.99);

      expect(result.success).toBe(true);
    });
  });

  // ============================================
  // Analytics Tests
  // ============================================

  describe('getAnalytics', () => {
    it('returns analytics summary', async () => {
      const analytics = await service.getAnalytics();

      expect(analytics).toHaveProperty('totalProducts');
      expect(analytics).toHaveProperty('productsByBrand');
      expect(analytics).toHaveProperty('averagePrice');
      expect(analytics).toHaveProperty('averageRating');

      expect(analytics.totalProducts).toBeGreaterThan(0);
      expect(Object.keys(analytics.productsByBrand).length).toBeGreaterThan(0);
      expect(analytics.averagePrice).toBeGreaterThan(0);
      expect(analytics.averageRating).toBeGreaterThan(0);
      expect(analytics.averageRating).toBeLessThanOrEqual(5);
    });

    it('includes all brands in analytics', async () => {
      const analytics = await service.getAnalytics();

      expect(analytics.productsByBrand).toHaveProperty('Apple');
      expect(analytics.productsByBrand).toHaveProperty('Tile');
    });
  });

  // ============================================
  // Data Integrity Tests
  // ============================================

  describe('product data integrity', () => {
    it('all products have required fields', async () => {
      const products = await service.getProducts();

      products.forEach((product) => {
        expect(product.id).toBeTruthy();
        expect(product.brand).toBeTruthy();
        expect(product.model).toBeTruthy();
        expect(product.name).toBeTruthy();
        expect(product.description).toBeTruthy();
        expect(product.trackerType).toBeTruthy();
        expect(product.features.length).toBeGreaterThan(0);
        expect(product.priceUsd).toBeGreaterThan(0);
        expect(product.affiliateUrl).toContain('http');
        expect(product.pairingGuideUrl).toContain('http');
        expect(product.useCases.length).toBeGreaterThan(0);
        expect(product.rating).toBeGreaterThan(0);
        expect(product.rating).toBeLessThanOrEqual(5);
        expect(product.reviewCount).toBeGreaterThan(0);
        expect(typeof product.inStock).toBe('boolean');
        expect(['replaceable', 'rechargeable', 'non-replaceable']).toContain(
          product.batteryType
        );
        expect(product.batteryLifeMonths).toBeGreaterThan(0);
        expect(typeof product.waterResistant).toBe('boolean');
        expect(product.rangeMeters).toBeGreaterThan(0);
      });
    });

    it('affiliate URLs are valid Amazon links with tags', async () => {
      const products = await service.getProducts();

      products.forEach((product) => {
        if (product.affiliateUrl.includes('amazon.com')) {
          expect(product.affiliateUrl).toContain('tag=');
        }
      });
    });
  });
});
