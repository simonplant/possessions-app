import { MovingInsuranceService } from '@/services/moving-insurance';
import {
  COVERAGE_TIERS,
  TRANSIT_INSURANCE_PROVIDER_INFO,
  BASE_PREMIUM_RATES,
  HIGH_VALUE_ITEM_THRESHOLD,
} from '@/db/schema';

// Mock the database
// eslint-disable-next-line @typescript-eslint/no-explicit-any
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
    movingProjects: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    movingInsuranceQuotes: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
  },
};

// Mock the integration service
jest.mock('@/services/integration', () => ({
  IntegrationService: jest.fn().mockImplementation(() => ({
    getPartnerBySlug: jest.fn().mockResolvedValue(null),
    createPartner: jest.fn().mockResolvedValue({ id: 'partner-1' }),
    checkRateLimit: jest.fn().mockResolvedValue(true),
    executeWithRetry: jest.fn().mockImplementation(async (fn) => fn()),
    trackClick: jest.fn().mockResolvedValue(undefined),
  })),
}));

describe('MovingInsuranceService', () => {
  let service: MovingInsuranceService;

  beforeEach(() => {
    jest.clearAllMocks();
    // Default mock behavior for where - returns itself for chaining
    mockWhere.mockReturnValue(mockDb);
    service = new MovingInsuranceService(mockDb);
  });

  describe('calculateCoverageNeeds', () => {
    it('calculates coverage needs from items at source location', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: 'location-1',
      });

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([
        { id: 'item-1', name: 'TV', currentValue: '1500', value: null, category: 'electronics' },
        { id: 'item-2', name: 'Sofa', currentValue: '2000', value: null, category: 'furniture' },
        { id: 'item-3', name: 'Watch', currentValue: '6000', value: null, category: 'jewelry' },
      ]);

      const result = await service.calculateCoverageNeeds('user-1', 'project-1');

      expect(result.totalInventoryValue).toBe(9500);
      expect(result.itemCount).toBe(3);
      expect(result.highValueItemCount).toBe(1); // Watch is over $5000
      expect(result.recommendedCoverage).toBe(10450); // 110% of total
      expect(result.minimumCoverage).toBe(9500);
    });

    it('identifies high-value items that require itemization', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: 'location-1',
      });

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([
        { id: 'item-1', name: 'Painting', currentValue: '10000', value: null, category: 'art' },
        {
          id: 'item-2',
          name: 'Diamond Ring',
          currentValue: '15000',
          value: null,
          category: 'jewelry',
        },
        { id: 'item-3', name: 'Book', currentValue: '20', value: null, category: 'books' },
      ]);

      const result = await service.calculateCoverageNeeds('user-1', 'project-1');

      expect(result.highValueItemCount).toBe(2);
      expect(result.highValueItems).toHaveLength(2);
      expect(result.highValueItems[0].name).toBe('Diamond Ring'); // Sorted by value descending
      expect(result.highValueItems[1].name).toBe('Painting');
      expect(result.highValueItems.every((item) => item.requiresRider)).toBe(true);
    });

    it('handles items with no value gracefully', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: 'location-1',
      });

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([
        { id: 'item-1', name: 'Unknown Item', currentValue: null, value: null, category: null },
        { id: 'item-2', name: 'Valued Item', currentValue: '500', value: null, category: null },
      ]);

      const result = await service.calculateCoverageNeeds('user-1', 'project-1');

      expect(result.itemCount).toBe(1); // Only items with value are counted
      expect(result.totalInventoryValue).toBe(500);
    });

    it('uses fallback value field when currentValue is not set', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: 'location-1',
      });

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([
        { id: 'item-1', name: 'Item', currentValue: null, value: '300', category: null },
      ]);

      const result = await service.calculateCoverageNeeds('user-1', 'project-1');

      expect(result.totalInventoryValue).toBe(300);
    });

    it('throws error if project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      await expect(service.calculateCoverageNeeds('user-1', 'project-1')).rejects.toThrow(
        'Moving project not found'
      );
    });
  });

  describe('getQuoteComparison', () => {
    it('returns comparison with cheapest and best coverage quotes', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: 'location-1',
      });

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([]);

      mockDb.query.movingInsuranceQuotes.findMany.mockResolvedValue([
        {
          id: 'quote-1',
          provider: 'movinginsurance',
          premiumAmount: '150',
          totalCoverageAmount: '25000',
          isAvailable: true,
          createdAt: new Date(),
        },
        {
          id: 'quote-2',
          provider: 'reli',
          premiumAmount: '100',
          totalCoverageAmount: '20000',
          isAvailable: true,
          createdAt: new Date(),
        },
        {
          id: 'quote-3',
          provider: 'aimco',
          premiumAmount: '200',
          totalCoverageAmount: '50000',
          isAvailable: true,
          createdAt: new Date(),
        },
      ]);

      const result = await service.getQuoteComparison('user-1', 'project-1');

      expect(result).not.toBeNull();
      expect(result!.cheapestQuote!.id).toBe('quote-2'); // $100 is cheapest
      expect(result!.bestCoverageQuote!.id).toBe('quote-3'); // $50000 is best coverage
      expect(result!.hasQuotes).toBe(true);
    });

    it('excludes unavailable quotes from best picks', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: null,
      });

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([]);

      mockDb.query.movingInsuranceQuotes.findMany.mockResolvedValue([
        {
          id: 'quote-1',
          provider: 'movinginsurance',
          premiumAmount: '50', // Cheapest but unavailable
          totalCoverageAmount: '10000',
          isAvailable: false,
          createdAt: new Date(),
        },
        {
          id: 'quote-2',
          provider: 'reli',
          premiumAmount: '100',
          totalCoverageAmount: '20000',
          isAvailable: true,
          createdAt: new Date(),
        },
      ]);

      const result = await service.getQuoteComparison('user-1', 'project-1');

      expect(result!.cheapestQuote!.id).toBe('quote-2'); // Skip unavailable
    });
  });

  describe('selectQuote', () => {
    it('selects a quote and deselects others for the same project', async () => {
      mockDb.query.movingInsuranceQuotes.findFirst.mockResolvedValue({
        id: 'quote-1',
        projectId: 'project-1',
        isSelected: false,
      });

      // First call to where() (deselect) doesn't need returning
      // Second call to where() (select) needs returning
      mockWhere
        .mockReturnValueOnce(Promise.resolve()) // First update (deselect)
        .mockReturnValueOnce({
          returning: jest.fn().mockResolvedValue([
            {
              id: 'quote-1',
              projectId: 'project-1',
              isSelected: true,
            },
          ]),
        });

      const result = await service.selectQuote('quote-1');

      expect(mockDb.update).toHaveBeenCalledTimes(2); // Deselect all, then select one
      expect(result!.isSelected).toBe(true);
    });

    it('returns null if quote not found', async () => {
      mockDb.query.movingInsuranceQuotes.findFirst.mockResolvedValue(null);

      const result = await service.selectQuote('non-existent');

      expect(result).toBeNull();
    });
  });

  describe('getClaimGuidance', () => {
    it('returns claim guidance for movinginsurance provider', () => {
      const guidance = service.getClaimGuidance('movinginsurance');

      expect(guidance.steps).toHaveLength(5);
      expect(guidance.steps[0].title).toBe('Document the Damage');
      expect(guidance.requiredDocuments).toContain('Photos of damaged items');
      expect(guidance.tips.length).toBeGreaterThan(0);
    });

    it('returns claim guidance for all providers', () => {
      const providers = ['movinginsurance', 'reli', 'aimco'] as const;

      for (const provider of providers) {
        const guidance = service.getClaimGuidance(provider);
        expect(guidance.steps.length).toBeGreaterThan(0);
        expect(guidance.requiredDocuments.length).toBeGreaterThan(0);
        expect(guidance.contactInfo.website).toContain(TRANSIT_INSURANCE_PROVIDER_INFO[provider].websiteUrl);
      }
    });
  });

  describe('generateInsuredItemsList', () => {
    it('returns items list from quote snapshot', async () => {
      mockDb.query.movingInsuranceQuotes.findFirst.mockResolvedValue({
        id: 'quote-1',
        projectId: 'project-1',
        totalCoverageAmount: '25000',
        deductible: '250',
        insuredItemsSnapshot: [
          { id: 'item-1', name: 'TV', value: 1500, category: 'electronics', requiresRider: false },
          {
            id: 'item-2',
            name: 'Watch',
            value: 6000,
            category: 'jewelry',
            requiresRider: true,
          },
        ],
      });

      const result = await service.generateInsuredItemsList('quote-1');

      expect(result).not.toBeNull();
      expect(result!.items).toHaveLength(2);
      expect(result!.totalValue).toBe(7500);
      expect(result!.summary.highValueCount).toBe(1);
      expect(result!.summary.coverageAmount).toBe(25000);
    });

    it('returns null if quote not found', async () => {
      mockDb.query.movingInsuranceQuotes.findFirst.mockResolvedValue(null);

      const result = await service.generateInsuredItemsList('non-existent');

      expect(result).toBeNull();
    });
  });

  describe('provider and tier info methods', () => {
    it('returns provider info for all providers', () => {
      const providers = ['movinginsurance', 'reli', 'aimco'] as const;

      for (const provider of providers) {
        const info = service.getProviderInfo(provider);
        expect(info.name).toBeTruthy();
        expect(info.features.length).toBeGreaterThan(0);
        expect(info.minCoverage).toBeGreaterThan(0);
        expect(info.maxCoverage).toBeGreaterThan(info.minCoverage);
      }
    });

    it('returns all providers info', () => {
      const allProviders = service.getAllProviderInfos();

      expect(Object.keys(allProviders)).toHaveLength(3);
      expect(allProviders.movinginsurance).toBeDefined();
      expect(allProviders.reli).toBeDefined();
      expect(allProviders.aimco).toBeDefined();
    });

    it('returns coverage tier info for all tiers', () => {
      const tiers = ['basic', 'standard', 'comprehensive', 'premium'] as const;

      for (const tier of tiers) {
        const info = service.getCoverageTierInfo(tier);
        expect(info.name).toBeTruthy();
        expect(info.description).toBeTruthy();
        expect(info.typicalPerils.length).toBeGreaterThan(0);
      }
    });

    it('returns all coverage tiers', () => {
      const allTiers = service.getAllCoverageTiers();

      expect(Object.keys(allTiers)).toHaveLength(4);
      expect(allTiers.premium.rateMultiplier).toBeGreaterThan(allTiers.basic.rateMultiplier);
    });
  });

  describe('hasValidQuotes', () => {
    it('returns true when valid quotes exist', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 7);

      mockDb.query.movingInsuranceQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', isAvailable: true, expiresAt: futureDate },
      ]);

      const result = await service.hasValidQuotes('project-1');

      expect(result).toBe(true);
    });

    it('returns false when all quotes are expired', async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 1);

      mockDb.query.movingInsuranceQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', isAvailable: true, expiresAt: pastDate },
      ]);

      const result = await service.hasValidQuotes('project-1');

      expect(result).toBe(false);
    });

    it('returns false when no quotes exist', async () => {
      mockDb.query.movingInsuranceQuotes.findMany.mockResolvedValue([]);

      const result = await service.hasValidQuotes('project-1');

      expect(result).toBe(false);
    });
  });

  describe('deleteQuotes', () => {
    it('deletes all quotes for a project', async () => {
      await service.deleteQuotes('project-1');

      expect(mockDb.delete).toHaveBeenCalled();
      expect(mockDb.where).toHaveBeenCalled();
    });
  });

  describe('constants', () => {
    it('has correct high value item threshold', () => {
      expect(HIGH_VALUE_ITEM_THRESHOLD).toBe(5000);
    });

    it('has ascending premium rates by tier', () => {
      expect(BASE_PREMIUM_RATES.basic).toBeLessThan(BASE_PREMIUM_RATES.standard);
      expect(BASE_PREMIUM_RATES.standard).toBeLessThan(BASE_PREMIUM_RATES.comprehensive);
      expect(BASE_PREMIUM_RATES.comprehensive).toBeLessThan(BASE_PREMIUM_RATES.premium);
    });

    it('has descending deductibles by tier', () => {
      expect(COVERAGE_TIERS.basic.typicalDeductible).toBeGreaterThan(
        COVERAGE_TIERS.standard.typicalDeductible
      );
      expect(COVERAGE_TIERS.standard.typicalDeductible).toBeGreaterThan(
        COVERAGE_TIERS.comprehensive.typicalDeductible
      );
      expect(COVERAGE_TIERS.comprehensive.typicalDeductible).toBeGreaterThan(
        COVERAGE_TIERS.premium.typicalDeductible
      );
    });
  });
});
