/**
 * StorageFinderService Tests
 * STOR-INT-001: Self-storage finder - Find and reserve units
 */
import { StorageFinderService } from '@/services/storage-finder';
import { STORAGE_SIZE_RECOMMENDATIONS } from '@/db/schema';

// Mock database
const mockDb = {
  query: {
    storageFinderQuotes: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
  },
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  insert: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  delete: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  returning: jest.fn(),
  orderBy: jest.fn().mockReturnThis(),
};

// Mock IntegrationService
jest.mock('@/services/integration', () => ({
  IntegrationService: jest.fn().mockImplementation(() => ({
    executeWithRetry: jest.fn().mockImplementation(async (fn) => fn()),
    getPartnerBySlug: jest.fn().mockResolvedValue(null),
    createPartner: jest.fn().mockResolvedValue({ id: 'partner-1', slug: 'sparefoot' }),
    trackClick: jest.fn().mockResolvedValue({}),
    getPartnerClicks: jest.fn().mockResolvedValue([]),
    recordConversion: jest.fn().mockResolvedValue({}),
  })),
}));

// Mock DeepLinkService
jest.mock('@/services/deep-link', () => ({
  DeepLinkService: jest.fn().mockImplementation(() => ({
    generateDeepLink: jest.fn().mockResolvedValue({
      deepLink: { id: 'dl-1', shortCode: 'abc123' },
      urls: { shortLink: 'https://app.com/go/abc123' },
    }),
  })),
}));

describe('StorageFinderService', () => {
  let service: StorageFinderService;

  beforeEach(() => {
    jest.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new StorageFinderService(mockDb as any);
  });

  describe('STORAGE_SIZE_RECOMMENDATIONS', () => {
    it('has all expected storage sizes', () => {
      const expectedSizes = ['5x5', '5x10', '5x15', '10x10', '10x15', '10x20', '10x25', '10x30'];
      expect(Object.keys(STORAGE_SIZE_RECOMMENDATIONS)).toEqual(expectedSizes);
    });

    it('has correct square footage for each size', () => {
      expect(STORAGE_SIZE_RECOMMENDATIONS['5x5'].squareFeet).toBe(25);
      expect(STORAGE_SIZE_RECOMMENDATIONS['5x10'].squareFeet).toBe(50);
      expect(STORAGE_SIZE_RECOMMENDATIONS['10x10'].squareFeet).toBe(100);
      expect(STORAGE_SIZE_RECOMMENDATIONS['10x20'].squareFeet).toBe(200);
    });

    it('has non-overlapping container ranges', () => {
      const sizes = Object.entries(STORAGE_SIZE_RECOMMENDATIONS);

      for (let i = 0; i < sizes.length - 1; i++) {
        const [, current] = sizes[i];
        const [, next] = sizes[i + 1];
        expect(current.maxContainers).toBeLessThan(next.minContainers);
      }
    });
  });

  describe('getStorageSizeRecommendation', () => {
    it('returns smallest size for few containers', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 5 }]),
        }),
      });

      const result = await service.getStorageSizeRecommendation('user-1');

      expect(result.recommendedSize).toBe('5x5');
      expect(result.squareFeet).toBe(25);
      expect(result.containerCount).toBe(5);
    });

    it('returns medium size for moderate containers', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 50 }]),
        }),
      });

      const result = await service.getStorageSizeRecommendation('user-1');

      expect(result.recommendedSize).toBe('10x10');
      expect(result.squareFeet).toBe(100);
    });

    it('returns largest size for many containers', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 200 }]),
        }),
      });

      const result = await service.getStorageSizeRecommendation('user-1');

      expect(result.recommendedSize).toBe('10x30');
      expect(result.squareFeet).toBe(300);
    });

    it('returns low confidence for few containers', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 3 }]),
        }),
      });

      const result = await service.getStorageSizeRecommendation('user-1');

      expect(result.confidence).toBe('low');
    });

    it('returns medium confidence for moderate containers', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 10 }]),
        }),
      });

      const result = await service.getStorageSizeRecommendation('user-1');

      expect(result.confidence).toBe('medium');
    });

    it('returns high confidence for many containers', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 25 }]),
        }),
      });

      const result = await service.getStorageSizeRecommendation('user-1');

      expect(result.confidence).toBe('high');
    });

    it('includes alternative size suggestions', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 50 }]),
        }),
      });

      const result = await service.getStorageSizeRecommendation('user-1');

      expect(result.alternativeSizes.length).toBeGreaterThan(0);
      expect(result.alternativeSizes.some((alt) => alt.reason.includes('Save money'))).toBe(true);
    });
  });

  describe('getStorageSizeForLocation', () => {
    it('calculates size for specific location', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 30 }]),
        }),
      });

      const result = await service.getStorageSizeForLocation('user-1', 'location-1');

      expect(result.containerCount).toBe(30);
      expect(result.recommendedSize).toBeDefined();
    });
  });

  describe('searchFacilities', () => {
    beforeEach(() => {
      // Setup mock for recommendation
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 50 }]),
        }),
      });
      // Return valid saved quotes
      mockDb.returning.mockResolvedValue([{
        id: 'quote-1',
        userId: 'user-1',
        facilityName: 'Test Storage',
        monthlyPrice: '100.00',
        unitSize: '10x10',
        isAvailable: true,
      }]);
    });

    it('returns search results with facilities', async () => {
      const result = await service.searchFacilities({
        userId: 'user-1',
        zipCode: '94105',
        radius: 25,
      });

      expect(result.recommendation).toBeDefined();
      expect(result.facilities).toBeDefined();
      expect(Array.isArray(result.facilities)).toBe(true);
      expect(result.searchParams.zipCode).toBe('94105');
      expect(result.searchParams.radius).toBe(25);
    });

    it('uses recommended size if not specified', async () => {
      const result = await service.searchFacilities({
        userId: 'user-1',
        zipCode: '94105',
      });

      expect(result.searchParams.unitSize).toBe(result.recommendation.recommendedSize);
    });

    it('uses specified unit size', async () => {
      const result = await service.searchFacilities({
        userId: 'user-1',
        zipCode: '94105',
        unitSize: '10x15',
      });

      expect(result.searchParams.unitSize).toBe('10x15');
    });

    it('defaults radius to 25 miles', async () => {
      const result = await service.searchFacilities({
        userId: 'user-1',
        zipCode: '94105',
      });

      expect(result.searchParams.radius).toBe(25);
    });

    it('includes fetchedAt timestamp', async () => {
      const result = await service.searchFacilities({
        userId: 'user-1',
        zipCode: '94105',
      });

      expect(result.fetchedAt).toBeDefined();
      expect(result.fetchedAt instanceof Date).toBe(true);
    });
  });

  describe('getQuotes', () => {
    it('returns quotes for user', async () => {
      const mockQuotes = [
        {
          id: 'quote-1',
          userId: 'user-1',
          facilityName: 'Storage A',
          monthlyPrice: '100.00',
          unitSize: '10x10',
        },
        {
          id: 'quote-2',
          userId: 'user-1',
          facilityName: 'Storage B',
          monthlyPrice: '120.00',
          unitSize: '10x10',
        },
      ];

      mockDb.query.storageFinderQuotes.findMany.mockResolvedValue(mockQuotes);

      const result = await service.getQuotes('user-1');

      expect(result).toEqual(mockQuotes);
      expect(result.length).toBe(2);
    });

    it('filters by zipCode when provided', async () => {
      mockDb.query.storageFinderQuotes.findMany.mockResolvedValue([]);

      await service.getQuotes('user-1', '94105');

      expect(mockDb.query.storageFinderQuotes.findMany).toHaveBeenCalled();
    });
  });

  describe('getQuote', () => {
    it('returns specific quote for user', async () => {
      const mockQuote = {
        id: 'quote-1',
        userId: 'user-1',
        facilityName: 'Storage A',
        monthlyPrice: '100.00',
      };

      mockDb.query.storageFinderQuotes.findFirst.mockResolvedValue(mockQuote);

      const result = await service.getQuote('quote-1', 'user-1');

      expect(result).toEqual(mockQuote);
    });

    it('returns null if quote not found', async () => {
      mockDb.query.storageFinderQuotes.findFirst.mockResolvedValue(null);

      const result = await service.getQuote('nonexistent', 'user-1');

      expect(result).toBeNull();
    });
  });

  describe('selectQuote', () => {
    it('marks quote as selected', async () => {
      const selectedQuote = {
        id: 'quote-1',
        userId: 'user-1',
        isSelected: true,
      };

      mockDb.returning.mockResolvedValue([selectedQuote]);

      const result = await service.selectQuote('quote-1', 'user-1');

      expect(result?.isSelected).toBe(true);
      expect(mockDb.update).toHaveBeenCalled();
    });

    it('returns null if quote not found', async () => {
      mockDb.returning.mockResolvedValue([]);

      const result = await service.selectQuote('nonexistent', 'user-1');

      expect(result).toBeNull();
    });
  });

  describe('trackReservationClick', () => {
    it('updates clickedAt timestamp', async () => {
      const mockQuote = {
        id: 'quote-1',
        userId: 'user-1',
        provider: 'sparefoot',
        reservationUrl: 'https://example.com/reserve',
      };

      mockDb.query.storageFinderQuotes.findFirst.mockResolvedValue(mockQuote);
      mockDb.returning.mockResolvedValue([{ ...mockQuote, clickedAt: new Date() }]);

      const result = await service.trackReservationClick('quote-1', 'user-1', {
        deviceType: 'desktop',
      });

      expect(result?.quote.clickedAt).toBeDefined();
      expect(result?.trackingId).toBeDefined();
    });

    it('returns null if quote not found', async () => {
      mockDb.query.storageFinderQuotes.findFirst.mockResolvedValue(null);

      const result = await service.trackReservationClick('nonexistent', 'user-1');

      expect(result).toBeNull();
    });
  });

  describe('recordConversion', () => {
    it('updates convertedAt timestamp', async () => {
      const convertedQuote = {
        id: 'quote-1',
        userId: 'user-1',
        provider: 'sparefoot',
        monthlyPrice: '100.00',
        convertedAt: new Date(),
      };

      mockDb.returning.mockResolvedValue([convertedQuote]);

      const result = await service.recordConversion('quote-1', 'user-1');

      expect(result?.convertedAt).toBeDefined();
    });
  });

  describe('hasValidQuotes', () => {
    it('returns true when valid quotes exist', async () => {
      const validQuotes = [
        {
          id: 'quote-1',
          isAvailable: true,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      ];

      mockDb.query.storageFinderQuotes.findMany.mockResolvedValue(validQuotes);

      const result = await service.hasValidQuotes('user-1', '94105');

      expect(result).toBe(true);
    });

    it('returns false when no valid quotes exist', async () => {
      const expiredQuotes = [
        {
          id: 'quote-1',
          isAvailable: true,
          expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
        },
      ];

      mockDb.query.storageFinderQuotes.findMany.mockResolvedValue(expiredQuotes);

      const result = await service.hasValidQuotes('user-1', '94105');

      expect(result).toBe(false);
    });

    it('returns false when quotes are unavailable', async () => {
      const unavailableQuotes = [
        {
          id: 'quote-1',
          isAvailable: false,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      ];

      mockDb.query.storageFinderQuotes.findMany.mockResolvedValue(unavailableQuotes);

      const result = await service.hasValidQuotes('user-1', '94105');

      expect(result).toBe(false);
    });
  });

  describe('deleteQuotes', () => {
    it('deletes quotes for user', async () => {
      await service.deleteQuotes('user-1');

      expect(mockDb.delete).toHaveBeenCalled();
    });

    it('deletes quotes for specific zipCode', async () => {
      await service.deleteQuotes('user-1', '94105');

      expect(mockDb.delete).toHaveBeenCalled();
    });
  });

  describe('compareFacilities', () => {
    it('builds feature matrix for comparison', async () => {
      const mockQuotes = [
        {
          id: 'quote-1',
          facilityName: 'Storage A',
          monthlyPrice: '100.00',
          moveInCost: '100.00',
          features: { climateControl: true, driveUpAccess: false },
        },
        {
          id: 'quote-2',
          facilityName: 'Storage B',
          monthlyPrice: '120.00',
          moveInCost: '120.00',
          features: { climateControl: false, driveUpAccess: true },
        },
      ];

      mockDb.query.storageFinderQuotes.findFirst
        .mockResolvedValueOnce(mockQuotes[0])
        .mockResolvedValueOnce(mockQuotes[1]);

      const result = await service.compareFacilities('user-1', ['quote-1', 'quote-2']);

      expect(result.quotes.length).toBe(2);
      expect(result.featureMatrix).toBeDefined();
      expect(result.featureMatrix['quote-1'].climateControl).toBe(true);
      expect(result.featureMatrix['quote-2'].driveUpAccess).toBe(true);
    });

    it('sorts price comparison by monthly price', async () => {
      const mockQuotes = [
        {
          id: 'quote-1',
          facilityName: 'Expensive Storage',
          monthlyPrice: '200.00',
          moveInCost: '200.00',
          features: {},
        },
        {
          id: 'quote-2',
          facilityName: 'Cheap Storage',
          monthlyPrice: '100.00',
          moveInCost: '100.00',
          features: {},
        },
      ];

      mockDb.query.storageFinderQuotes.findFirst
        .mockResolvedValueOnce(mockQuotes[0])
        .mockResolvedValueOnce(mockQuotes[1]);

      const result = await service.compareFacilities('user-1', ['quote-1', 'quote-2']);

      expect(result.priceComparison[0].monthlyPrice).toBe(100);
      expect(result.priceComparison[1].monthlyPrice).toBe(200);
    });
  });
});
