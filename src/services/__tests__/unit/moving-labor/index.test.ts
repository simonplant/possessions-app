import { MovingLaborService } from '@/services/moving-labor';
import { LABOR_ESTIMATION_CONSTANTS, LABOR_PROVIDER_INFO } from '@/db/schema';

// Mock the database
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb: any = {
  insert: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  returning: jest.fn(),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  delete: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  query: {
    movingProjects: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    laborQuotes: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    partners: {
      findFirst: jest.fn(),
    },
  },
};

// Mock IntegrationService
jest.mock('@/services/integration', () => ({
  IntegrationService: jest.fn().mockImplementation(() => ({
    executeWithRetry: jest.fn().mockImplementation(async (fn) => fn()),
    checkRateLimit: jest.fn().mockResolvedValue(true),
    getPartnerBySlug: jest.fn().mockResolvedValue(null),
    createPartner: jest.fn().mockResolvedValue({ id: 'partner-1', slug: 'hireahelper' }),
    trackClick: jest.fn().mockResolvedValue({}),
  })),
}));

describe('MovingLaborService', () => {
  let service: MovingLaborService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new MovingLaborService(mockDb);
  });

  describe('calculateLaborEstimation', () => {
    it('returns minimum laborers (2) for small moves', () => {
      const result = service.calculateLaborEstimation(10, 5, 100);

      expect(result.laborersNeeded).toBe(2);
      expect(result.itemCount).toBe(10);
      expect(result.containerCount).toBe(5);
      expect(result.estimatedWeight).toBe(100);
    });

    it('returns minimum hours (2) for very small moves', () => {
      const result = service.calculateLaborEstimation(5, 2, 50);

      expect(result.laborHoursEstimated).toBeGreaterThanOrEqual(
        LABOR_ESTIMATION_CONSTANTS.MIN_HOURS
      );
    });

    it('scales laborers based on item count thresholds', () => {
      // Small move: 2 laborers
      const small = service.calculateLaborEstimation(30, 10, 500);
      expect(small.laborersNeeded).toBe(2);

      // Medium move: 3 laborers
      const medium = service.calculateLaborEstimation(80, 30, 2000);
      expect(medium.laborersNeeded).toBe(3);

      // Large move: 4 laborers
      const large = service.calculateLaborEstimation(150, 50, 4000);
      expect(large.laborersNeeded).toBe(4);
    });

    it('calculates hours based on whichever is higher: items or weight', () => {
      // More items, less weight - items should drive hours
      const itemDriven = service.calculateLaborEstimation(100, 20, 500);

      // Fewer items, more weight - weight should drive hours
      const weightDriven = service.calculateLaborEstimation(30, 10, 3000);

      // Both should have different hour calculations
      expect(itemDriven.breakdown.hoursBasedOnItems).toBeGreaterThan(
        itemDriven.breakdown.hoursBasedOnWeight
      );
      expect(weightDriven.breakdown.hoursBasedOnWeight).toBeGreaterThan(
        weightDriven.breakdown.hoursBasedOnItems
      );
    });

    it('rounds hours to nearest 0.5', () => {
      const result = service.calculateLaborEstimation(45, 15, 800);

      // Hours should be a multiple of 0.5
      expect(result.laborHoursEstimated % 0.5).toBe(0);
    });

    it('sets confidence based on data quality', () => {
      // Low confidence: few items, low weight
      const low = service.calculateLaborEstimation(5, 2, 50);
      expect(low.confidence).toBe('low');

      // Medium confidence: some items or weight
      const medium = service.calculateLaborEstimation(15, 5, 50);
      expect(medium.confidence).toBe('medium');

      // High confidence: many items and weight
      const high = service.calculateLaborEstimation(100, 40, 1000);
      expect(high.confidence).toBe('high');
    });

    it('includes breakdown details', () => {
      const result = service.calculateLaborEstimation(60, 20, 1200);

      expect(result.breakdown).toEqual({
        itemsPerHourPerLaborer: LABOR_ESTIMATION_CONSTANTS.ITEMS_PER_HOUR_PER_LABORER,
        weightPerHourPerLaborer: LABOR_ESTIMATION_CONSTANTS.LBS_PER_HOUR_PER_LABORER,
        hoursBasedOnItems: expect.any(Number),
        hoursBasedOnWeight: expect.any(Number),
      });
    });

    it('handles zero items and weight', () => {
      const result = service.calculateLaborEstimation(0, 0, 0);

      expect(result.laborersNeeded).toBe(2); // Minimum
      expect(result.laborHoursEstimated).toBe(2); // Minimum hours
      expect(result.confidence).toBe('low');
    });
  });

  describe('estimateLaborHours', () => {
    it('fetches project and calculates estimation', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: 'location-1',
      });

      // Mock item count query
      mockDb.where.mockResolvedValueOnce([{ count: 50 }]);
      // Mock weight query
      mockDb.where.mockResolvedValueOnce([
        { weight: { value: 20, unit: 'lbs' } },
        { weight: { value: 30, unit: 'lbs' } },
      ]);
      // Mock container count query
      mockDb.where.mockResolvedValueOnce([{ count: 15 }]);

      const result = await service.estimateLaborHours({
        userId: 'user-1',
        projectId: 'project-1',
      });

      expect(result.itemCount).toBe(50);
      expect(result.containerCount).toBe(15);
      expect(result.estimatedWeight).toBe(50); // 20 + 30
      expect(result.laborersNeeded).toBeGreaterThanOrEqual(2);
    });

    it('throws error if project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      await expect(
        service.estimateLaborHours({
          userId: 'user-1',
          projectId: 'nonexistent',
        })
      ).rejects.toThrow('Moving project not found');
    });

    it('converts kg to lbs for weight', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: 'location-1',
      });

      mockDb.where.mockResolvedValueOnce([{ count: 10 }]);
      mockDb.where.mockResolvedValueOnce([{ weight: { value: 10, unit: 'kg' } }]);
      mockDb.where.mockResolvedValueOnce([{ count: 5 }]);

      const result = await service.estimateLaborHours({
        userId: 'user-1',
        projectId: 'project-1',
      });

      // 10 kg * 2.205 = 22.05 lbs, rounded to 22
      expect(result.estimatedWeight).toBe(22);
    });

    it('estimates weight from item count if no weight data', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: 'location-1',
      });

      mockDb.where.mockResolvedValueOnce([{ count: 20 }]);
      mockDb.where.mockResolvedValueOnce([]); // No weight data
      mockDb.where.mockResolvedValueOnce([{ count: 5 }]);

      const result = await service.estimateLaborHours({
        userId: 'user-1',
        projectId: 'project-1',
      });

      // Default estimation: 10 lbs per item = 200 lbs
      expect(result.estimatedWeight).toBe(200);
    });
  });

  describe('getQuotes', () => {
    it('returns quotes for a project ordered by date', async () => {
      const mockQuotes = [
        { id: 'quote-1', provider: 'hireahelper', totalPrice: '240.00' },
        { id: 'quote-2', provider: 'dolly', totalPrice: '180.00' },
      ];
      mockDb.query.laborQuotes.findMany.mockResolvedValue(mockQuotes);

      const result = await service.getQuotes('project-1');

      expect(result).toEqual(mockQuotes);
    });

    it('returns empty array if no quotes', async () => {
      mockDb.query.laborQuotes.findMany.mockResolvedValue([]);

      const result = await service.getQuotes('project-1');

      expect(result).toEqual([]);
    });
  });

  describe('getQuote', () => {
    it('returns specific quote by id', async () => {
      const mockQuote = { id: 'quote-1', provider: 'hireahelper' };
      mockDb.query.laborQuotes.findFirst.mockResolvedValue(mockQuote);

      const result = await service.getQuote('quote-1');

      expect(result).toEqual(mockQuote);
    });

    it('returns null if quote not found', async () => {
      mockDb.query.laborQuotes.findFirst.mockResolvedValue(null);

      const result = await service.getQuote('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('selectQuote', () => {
    it('unselects previous and selects new quote', async () => {
      mockDb.query.laborQuotes.findFirst.mockResolvedValue({
        id: 'quote-1',
        projectId: 'project-1',
      });
      mockDb.returning.mockResolvedValue([{ id: 'quote-1', isSelected: true }]);

      const result = await service.selectQuote('quote-1');

      expect(mockDb.update).toHaveBeenCalledTimes(2);
      expect(result?.isSelected).toBe(true);
    });

    it('returns null if quote not found', async () => {
      mockDb.query.laborQuotes.findFirst.mockResolvedValue(null);

      const result = await service.selectQuote('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('trackBookingClick', () => {
    it('updates click timestamp and tracks in integration service', async () => {
      mockDb.query.laborQuotes.findFirst.mockResolvedValue({
        id: 'quote-1',
        projectId: 'project-1',
        provider: 'hireahelper',
        bookingUrl: 'https://example.com',
      });
      mockDb.returning.mockResolvedValue([
        { id: 'quote-1', clickedAt: new Date(), bookingUrl: 'https://example.com' },
      ]);

      const result = await service.trackBookingClick('quote-1', 'user-1', {
        deviceType: 'mobile',
        userAgent: 'Mozilla/5.0',
      });

      expect(result).not.toBeNull();
      expect(result?.trackingId).toBeDefined();
      expect(mockDb.update).toHaveBeenCalled();
    });

    it('returns null if quote not found', async () => {
      mockDb.query.laborQuotes.findFirst.mockResolvedValue(null);

      const result = await service.trackBookingClick('nonexistent', 'user-1');

      expect(result).toBeNull();
    });
  });

  describe('hasValidQuotes', () => {
    it('returns true when valid quotes exist', async () => {
      mockDb.query.laborQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', isAvailable: true, expiresAt: new Date(Date.now() + 86400000) },
      ]);

      const result = await service.hasValidQuotes('project-1');

      expect(result).toBe(true);
    });

    it('returns false when no available quotes', async () => {
      mockDb.query.laborQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', isAvailable: false },
      ]);

      const result = await service.hasValidQuotes('project-1');

      expect(result).toBe(false);
    });

    it('returns false when quotes are expired', async () => {
      mockDb.query.laborQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', isAvailable: true, expiresAt: new Date(Date.now() - 86400000) },
      ]);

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

  describe('getProviderInfo', () => {
    it('returns provider info for hireahelper', () => {
      const info = service.getProviderInfo('hireahelper');

      expect(info).toEqual(LABOR_PROVIDER_INFO.hireahelper);
      expect(info.name).toBe('HireAHelper');
    });

    it('returns provider info for dolly', () => {
      const info = service.getProviderInfo('dolly');

      expect(info).toEqual(LABOR_PROVIDER_INFO.dolly);
      expect(info.name).toBe('Dolly');
    });

    it('returns provider info for taskrabbit', () => {
      const info = service.getProviderInfo('taskrabbit');

      expect(info).toEqual(LABOR_PROVIDER_INFO.taskrabbit);
      expect(info.name).toBe('TaskRabbit');
    });
  });

  describe('getAllProviderInfos', () => {
    it('returns all provider infos', () => {
      const infos = service.getAllProviderInfos();

      expect(Object.keys(infos)).toEqual(['hireahelper', 'dolly', 'taskrabbit']);
    });
  });

  describe('getQuoteComparison', () => {
    it('returns comparison with estimation and quotes', async () => {
      // Mock for getQuotes
      mockDb.query.laborQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', provider: 'hireahelper', totalPrice: '240.00', isAvailable: true },
        { id: 'quote-2', provider: 'dolly', totalPrice: '180.00', isAvailable: true },
      ]);

      // Mock for estimateLaborHours
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: null,
      });
      mockDb.where.mockResolvedValueOnce([{ count: 50 }]);
      mockDb.where.mockResolvedValueOnce([]);
      mockDb.where.mockResolvedValueOnce([{ count: 10 }]);

      const result = await service.getQuoteComparison('user-1', 'project-1');

      expect(result).not.toBeNull();
      expect(result?.quotes.length).toBe(2);
      expect(result?.cheapestQuote?.provider).toBe('dolly');
      expect(result?.hasQuotes).toBe(true);
    });

    it('finds cheapest available quote', async () => {
      mockDb.query.laborQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', provider: 'hireahelper', totalPrice: '300.00', isAvailable: true },
        { id: 'quote-2', provider: 'dolly', totalPrice: '150.00', isAvailable: false },
        { id: 'quote-3', provider: 'taskrabbit', totalPrice: '200.00', isAvailable: true },
      ]);
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: null,
      });
      mockDb.where.mockResolvedValueOnce([{ count: 20 }]);
      mockDb.where.mockResolvedValueOnce([]);
      mockDb.where.mockResolvedValueOnce([{ count: 5 }]);

      const result = await service.getQuoteComparison('user-1', 'project-1');

      // Should skip unavailable dolly ($150) and pick taskrabbit ($200)
      expect(result?.cheapestQuote?.provider).toBe('taskrabbit');
    });
  });

  describe('LABOR_ESTIMATION_CONSTANTS', () => {
    it('has correct minimum values', () => {
      expect(LABOR_ESTIMATION_CONSTANTS.MIN_LABORERS).toBe(2);
      expect(LABOR_ESTIMATION_CONSTANTS.MIN_HOURS).toBe(2);
    });

    it('has provider rates for all providers', () => {
      expect(LABOR_ESTIMATION_CONSTANTS.PROVIDER_RATES.hireahelper).toBeDefined();
      expect(LABOR_ESTIMATION_CONSTANTS.PROVIDER_RATES.dolly).toBeDefined();
      expect(LABOR_ESTIMATION_CONSTANTS.PROVIDER_RATES.taskrabbit).toBeDefined();
    });

    it('has laborer thresholds that scale up', () => {
      const thresholds = LABOR_ESTIMATION_CONSTANTS.LABORER_THRESHOLDS;

      for (let i = 1; i < thresholds.length; i++) {
        expect(thresholds[i].laborers).toBeGreaterThanOrEqual(thresholds[i - 1].laborers);
      }
    });
  });
});
