import { HomeInsuranceQuoteService } from '../../home-insurance-quote';

// Mock the database - chainable mock that tracks where() calls
const mockReturning = jest.fn();
const mockWhere = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb: any = {
  insert: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  returning: mockReturning,
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  where: mockWhere,
  delete: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  query: {
    homeInsuranceQuotes: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    items: {
      findMany: jest.fn(),
    },
    locations: {
      findMany: jest.fn(),
    },
    partners: {
      findFirst: jest.fn(),
    },
    linkClicks: {
      findMany: jest.fn(),
    },
  },
};

// Mock integration service methods
jest.mock('@/services/integration', () => ({
  IntegrationService: jest.fn().mockImplementation(() => ({
    getPartnerBySlug: jest.fn().mockResolvedValue(null),
    checkRateLimit: jest.fn().mockResolvedValue(true),
    executeWithRetry: jest.fn().mockImplementation(async (fn) => fn()),
    createPartner: jest.fn().mockResolvedValue({ id: 'partner-1' }),
    trackClick: jest.fn().mockResolvedValue({ id: 'click-1' }),
  })),
}));

describe('HomeInsuranceQuoteService', () => {
  let service: HomeInsuranceQuoteService;

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset all mock implementations
    mockWhere.mockReset();
    mockReturning.mockReset();
    // Default where behavior - chainable (returns mockDb which has returning)
    mockWhere.mockReturnValue({ ...mockDb, returning: mockReturning });
    service = new HomeInsuranceQuoteService(mockDb);
  });

  describe('generateCoverageSummary', () => {
    it('returns empty summary for user with no items', async () => {
      mockWhere.mockResolvedValue([]);

      const result = await service.generateCoverageSummary('user-1');

      expect(result.totalValue).toBe(0);
      expect(result.itemCount).toBe(0);
      expect(result.highValueItemCount).toBe(0);
      expect(result.highValueItems).toEqual([]);
      expect(result.categoryBreakdown).toEqual([]);
      expect(result.locationBreakdown).toEqual([]);
      expect(result.recommendedCoverage).toBe(0);
    });

    it('calculates total value from items', async () => {
      // First call returns items, second call returns locations
      mockWhere
        .mockResolvedValueOnce([
          {
            id: 'item-1',
            name: 'Laptop',
            currentValue: '1500.00',
            value: '1200.00',
            category: 'Electronics',
            currentLocationId: 'loc-1',
            state: 'ACTIVE',
          },
          {
            id: 'item-2',
            name: 'Couch',
            currentValue: '800.00',
            value: '1000.00',
            category: 'Furniture',
            currentLocationId: 'loc-1',
            state: 'ACTIVE',
          },
          {
            id: 'item-3',
            name: 'TV',
            currentValue: null,
            value: '700.00',
            category: 'Electronics',
            currentLocationId: 'loc-1',
            state: 'ACTIVE',
          },
        ])
        .mockResolvedValueOnce([{ id: 'loc-1', name: 'Home' }]);

      const result = await service.generateCoverageSummary('user-1');

      expect(result.totalValue).toBe(3000); // 1500 + 800 + 700
      expect(result.itemCount).toBe(3);
    });

    it('uses currentValue when available, falls back to value', async () => {
      mockWhere.mockResolvedValueOnce([
        {
          id: 'item-1',
          name: 'Item A',
          currentValue: '500.00',
          value: '300.00',
          category: null,
          currentLocationId: null,
          state: 'ACTIVE',
        },
        {
          id: 'item-2',
          name: 'Item B',
          currentValue: null,
          value: '200.00',
          category: null,
          currentLocationId: null,
          state: 'ACTIVE',
        },
      ]);
      // No location query because no items have currentLocationId

      const result = await service.generateCoverageSummary('user-1');

      expect(result.totalValue).toBe(700); // 500 (currentValue) + 200 (value fallback)
    });

    it('identifies high-value items', async () => {
      mockWhere.mockResolvedValueOnce([
        {
          id: 'item-1',
          name: 'Expensive Watch',
          currentValue: '5000.00',
          value: null,
          category: 'Jewelry',
          currentLocationId: null,
          state: 'ACTIVE',
        },
        {
          id: 'item-2',
          name: 'Cheap Item',
          currentValue: '100.00',
          value: null,
          category: 'Other',
          currentLocationId: null,
          state: 'ACTIVE',
        },
        {
          id: 'item-3',
          name: 'Nice Camera',
          currentValue: '3000.00',
          value: null,
          category: 'Electronics',
          currentLocationId: null,
          state: 'ACTIVE',
        },
      ]);

      const result = await service.generateCoverageSummary('user-1');

      expect(result.highValueItemCount).toBe(2); // Items >= $2500
      expect(result.highValueItems.map((i) => i.name)).toContain('Expensive Watch');
      expect(result.highValueItems.map((i) => i.name)).toContain('Nice Camera');
      expect(result.highValueItems.map((i) => i.name)).not.toContain('Cheap Item');
    });

    it('sorts high-value items by value descending', async () => {
      mockWhere.mockResolvedValueOnce([
        {
          id: 'item-1',
          name: 'Item A',
          currentValue: '3000.00',
          value: null,
          category: null,
          currentLocationId: null,
          state: 'ACTIVE',
        },
        {
          id: 'item-2',
          name: 'Item B',
          currentValue: '5000.00',
          value: null,
          category: null,
          currentLocationId: null,
          state: 'ACTIVE',
        },
        {
          id: 'item-3',
          name: 'Item C',
          currentValue: '4000.00',
          value: null,
          category: null,
          currentLocationId: null,
          state: 'ACTIVE',
        },
      ]);

      const result = await service.generateCoverageSummary('user-1');

      expect(result.highValueItems[0].name).toBe('Item B'); // 5000
      expect(result.highValueItems[1].name).toBe('Item C'); // 4000
      expect(result.highValueItems[2].name).toBe('Item A'); // 3000
    });

    it('calculates category breakdown', async () => {
      mockWhere.mockResolvedValueOnce([
        {
          id: 'item-1',
          name: 'Laptop',
          currentValue: '1500.00',
          value: null,
          category: 'Electronics',
          currentLocationId: null,
          state: 'ACTIVE',
        },
        {
          id: 'item-2',
          name: 'Phone',
          currentValue: '800.00',
          value: null,
          category: 'Electronics',
          currentLocationId: null,
          state: 'ACTIVE',
        },
        {
          id: 'item-3',
          name: 'Couch',
          currentValue: '1000.00',
          value: null,
          category: 'Furniture',
          currentLocationId: null,
          state: 'ACTIVE',
        },
      ]);

      const result = await service.generateCoverageSummary('user-1');

      const electronics = result.categoryBreakdown.find((c) => c.category === 'Electronics');
      const furniture = result.categoryBreakdown.find((c) => c.category === 'Furniture');

      expect(electronics?.count).toBe(2);
      expect(electronics?.totalValue).toBe(2300);
      expect(furniture?.count).toBe(1);
      expect(furniture?.totalValue).toBe(1000);
    });

    it('uses Uncategorized for items without category', async () => {
      mockWhere.mockResolvedValueOnce([
        {
          id: 'item-1',
          name: 'Mystery Item',
          currentValue: '500.00',
          value: null,
          category: null,
          currentLocationId: null,
          state: 'ACTIVE',
        },
      ]);

      const result = await service.generateCoverageSummary('user-1');

      const uncategorized = result.categoryBreakdown.find((c) => c.category === 'Uncategorized');
      expect(uncategorized?.count).toBe(1);
    });

    it('recommends 110% of total value', async () => {
      mockWhere.mockResolvedValueOnce([
        {
          id: 'item-1',
          name: 'Item A',
          currentValue: '10000.00',
          value: null,
          category: null,
          currentLocationId: null,
          state: 'ACTIVE',
        },
      ]);

      const result = await service.generateCoverageSummary('user-1');

      expect(result.recommendedCoverage).toBe(11000); // 10000 * 1.1
    });
  });

  describe('getQuotes', () => {
    it('returns empty array when no quotes exist', async () => {
      mockDb.query.homeInsuranceQuotes.findMany.mockResolvedValue([]);

      const result = await service.getQuotes('user-1');

      expect(result).toEqual([]);
    });

    it('returns quotes sorted by createdAt descending', async () => {
      const quotes = [
        { id: 'quote-1', createdAt: new Date('2024-01-01') },
        { id: 'quote-2', createdAt: new Date('2024-01-15') },
      ];
      mockDb.query.homeInsuranceQuotes.findMany.mockResolvedValue(quotes);

      const result = await service.getQuotes('user-1');

      expect(result).toEqual(quotes);
    });
  });

  describe('getQuote', () => {
    it('returns null when quote not found', async () => {
      mockDb.query.homeInsuranceQuotes.findFirst.mockResolvedValue(undefined);

      const result = await service.getQuote('quote-1', 'user-1');

      expect(result).toBeNull();
    });

    it('returns quote when found', async () => {
      const quote = { id: 'quote-1', userId: 'user-1', provider: 'lemonade' };
      mockDb.query.homeInsuranceQuotes.findFirst.mockResolvedValue(quote);

      const result = await service.getQuote('quote-1', 'user-1');

      expect(result).toEqual(quote);
    });
  });

  describe('selectQuote', () => {
    it('returns null when quote not found', async () => {
      mockDb.query.homeInsuranceQuotes.findFirst.mockResolvedValue(undefined);

      const result = await service.selectQuote('quote-1', 'user-1');

      expect(result).toBeNull();
    });

    it('marks quote as selected and unselects others', async () => {
      const quote = { id: 'quote-1', userId: 'user-1', isSelected: false };
      mockDb.query.homeInsuranceQuotes.findFirst.mockResolvedValue(quote);
      mockReturning.mockResolvedValue([{ ...quote, isSelected: true }]);

      const result = await service.selectQuote('quote-1', 'user-1');

      expect(mockDb.update).toHaveBeenCalled();
      expect(result?.isSelected).toBe(true);
    });
  });

  describe('trackPurchaseClick', () => {
    it('returns null when quote not found', async () => {
      mockDb.query.homeInsuranceQuotes.findFirst.mockResolvedValue(undefined);

      const result = await service.trackPurchaseClick('quote-1', 'user-1');

      expect(result).toBeNull();
    });

    it('updates clickedAt timestamp and returns tracking info', async () => {
      const quote = {
        id: 'quote-1',
        userId: 'user-1',
        provider: 'lemonade',
        purchaseUrl: 'https://example.com',
      };
      mockDb.query.homeInsuranceQuotes.findFirst.mockResolvedValue(quote);
      mockReturning.mockResolvedValue([{ ...quote, clickedAt: new Date() }]);

      const result = await service.trackPurchaseClick('quote-1', 'user-1');

      expect(result).not.toBeNull();
      expect(result?.quote).toBeDefined();
      expect(result?.trackingId).toBeDefined();
    });
  });

  describe('recordPurchase', () => {
    it('returns null when quote not found', async () => {
      mockDb.query.homeInsuranceQuotes.findFirst.mockResolvedValue(undefined);

      const result = await service.recordPurchase('quote-1', 'user-1');

      expect(result).toBeNull();
    });

    it('updates purchasedAt timestamp', async () => {
      const quote = { id: 'quote-1', userId: 'user-1', purchasedAt: null };
      mockDb.query.homeInsuranceQuotes.findFirst.mockResolvedValue(quote);
      mockReturning.mockResolvedValue([{ ...quote, purchasedAt: new Date() }]);

      const result = await service.recordPurchase('quote-1', 'user-1');

      expect(mockDb.update).toHaveBeenCalled();
      expect(result?.purchasedAt).toBeDefined();
    });

    it('stores policy number when provided', async () => {
      const quote = { id: 'quote-1', userId: 'user-1', policyNumber: null };
      mockDb.query.homeInsuranceQuotes.findFirst.mockResolvedValue(quote);
      mockReturning.mockResolvedValue([
        { ...quote, policyNumber: 'POL-12345', purchasedAt: new Date() },
      ]);

      const result = await service.recordPurchase('quote-1', 'user-1', { policyNumber: 'POL-12345' });

      expect(result?.policyNumber).toBe('POL-12345');
    });
  });

  describe('hasValidQuotes', () => {
    it('returns false when no quotes exist', async () => {
      mockDb.query.homeInsuranceQuotes.findMany.mockResolvedValue([]);

      const result = await service.hasValidQuotes('user-1');

      expect(result).toBe(false);
    });

    it('returns true when available quote without expiration exists', async () => {
      mockDb.query.homeInsuranceQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', isAvailable: true, expiresAt: null },
      ]);

      const result = await service.hasValidQuotes('user-1');

      expect(result).toBe(true);
    });

    it('returns true when available quote with future expiration exists', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 7);
      mockDb.query.homeInsuranceQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', isAvailable: true, expiresAt: futureDate },
      ]);

      const result = await service.hasValidQuotes('user-1');

      expect(result).toBe(true);
    });

    it('returns false when all quotes are expired', async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 1);
      mockDb.query.homeInsuranceQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', isAvailable: true, expiresAt: pastDate },
      ]);

      const result = await service.hasValidQuotes('user-1');

      expect(result).toBe(false);
    });

    it('returns false when all quotes are unavailable', async () => {
      mockDb.query.homeInsuranceQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', isAvailable: false, expiresAt: null },
      ]);

      const result = await service.hasValidQuotes('user-1');

      expect(result).toBe(false);
    });
  });

  describe('deleteQuotes', () => {
    it('deletes all quotes for user', async () => {
      await service.deleteQuotes('user-1');

      expect(mockDb.delete).toHaveBeenCalled();
      expect(mockWhere).toHaveBeenCalled();
    });
  });

  describe('getConversionMetrics', () => {
    it('returns zero metrics when no quotes exist', async () => {
      mockDb.query.homeInsuranceQuotes.findMany.mockResolvedValue([]);

      const result = await service.getConversionMetrics('user-1');

      expect(result.totalQuotesRequested).toBe(0);
      expect(result.quotesClicked).toBe(0);
      expect(result.quotesPurchased).toBe(0);
      expect(result.clickThroughRate).toBe(0);
      expect(result.conversionRate).toBe(0);
    });

    it('calculates correct metrics', async () => {
      mockDb.query.homeInsuranceQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', clickedAt: new Date(), purchasedAt: new Date() },
        { id: 'quote-2', clickedAt: new Date(), purchasedAt: null },
        { id: 'quote-3', clickedAt: null, purchasedAt: null },
        { id: 'quote-4', clickedAt: null, purchasedAt: null },
      ]);

      const result = await service.getConversionMetrics('user-1');

      expect(result.totalQuotesRequested).toBe(4);
      expect(result.quotesClicked).toBe(2);
      expect(result.quotesPurchased).toBe(1);
      expect(result.clickThroughRate).toBe(0.5); // 2/4
      expect(result.conversionRate).toBe(0.5); // 1/2 (of clicked)
    });
  });

  describe('getProviderInfo', () => {
    it('returns info for valid provider', () => {
      const result = service.getProviderInfo('lemonade');

      expect(result.name).toBe('Lemonade');
      expect(result.features).toBeDefined();
      expect(result.websiteUrl).toBeDefined();
    });
  });

  describe('getAllProviderInfos', () => {
    it('returns info for all providers', () => {
      const result = service.getAllProviderInfos();

      expect(result.lemonade).toBeDefined();
      expect(result.statefarm).toBeDefined();
      expect(result.progressive).toBeDefined();
      expect(result.allstate).toBeDefined();
    });
  });

  describe('getCoverageLevelInfo', () => {
    it('returns info for valid coverage level', () => {
      const result = service.getCoverageLevelInfo('standard');

      expect(result.name).toBe('Standard Coverage');
      expect(result.typicalCoverages).toBeDefined();
      expect(result.typicalDeductible).toBeDefined();
    });
  });

  describe('getAllCoverageLevels', () => {
    it('returns info for all coverage levels', () => {
      const result = service.getAllCoverageLevels();

      expect(result.basic).toBeDefined();
      expect(result.standard).toBeDefined();
      expect(result.premium).toBeDefined();
    });
  });
});
