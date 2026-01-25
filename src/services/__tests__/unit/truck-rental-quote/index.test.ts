import { TruckRentalQuoteService } from '@/services/truck-rental-quote';
import { TRUCK_SIZE_RECOMMENDATIONS } from '@/db/schema/truck-rental-quotes';

// Mock the IntegrationService
jest.mock('@/services/integration', () => ({
  IntegrationService: jest.fn().mockImplementation(() => ({
    executeWithRetry: jest.fn().mockImplementation((fn) => fn()),
    getPartnerBySlug: jest.fn().mockResolvedValue(null),
    createPartner: jest.fn().mockResolvedValue({ id: 'partner-1' }),
    trackClick: jest.fn().mockResolvedValue({}),
  })),
  DEFAULT_RETRY_CONFIG: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 10000 },
}));

// Mock the error logger
jest.mock('@/lib/error-logger', () => ({
  createErrorLogger: jest.fn().mockReturnValue({
    error: jest.fn(),
    warning: jest.fn(),
    critical: jest.fn(),
  }),
}));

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
    truckRentalQuotes: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
  },
};

describe('TruckRentalQuoteService', () => {
  let service: TruckRentalQuoteService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new TruckRentalQuoteService(mockDb);
  });

  describe('calculateTruckSizeFromCount', () => {
    it('recommends 10ft truck for 0-20 containers', () => {
      const result = service.calculateTruckSizeFromCount(15);
      expect(result.recommendedSize).toBe('10ft');
      expect(result.containerCount).toBe(15);
      expect(result.description).toBe(TRUCK_SIZE_RECOMMENDATIONS['10ft'].description);
      expect(result.rooms).toBe(TRUCK_SIZE_RECOMMENDATIONS['10ft'].rooms);
    });

    it('recommends 12ft truck for 21-40 containers', () => {
      const result = service.calculateTruckSizeFromCount(30);
      expect(result.recommendedSize).toBe('12ft');
      expect(result.containerCount).toBe(30);
    });

    it('recommends 15ft truck for 41-60 containers', () => {
      const result = service.calculateTruckSizeFromCount(50);
      expect(result.recommendedSize).toBe('15ft');
    });

    it('recommends 17ft truck for 61-80 containers', () => {
      const result = service.calculateTruckSizeFromCount(70);
      expect(result.recommendedSize).toBe('17ft');
    });

    it('recommends 20ft truck for 81-120 containers', () => {
      const result = service.calculateTruckSizeFromCount(100);
      expect(result.recommendedSize).toBe('20ft');
    });

    it('recommends 22ft truck for 121-160 containers', () => {
      const result = service.calculateTruckSizeFromCount(140);
      expect(result.recommendedSize).toBe('22ft');
    });

    it('recommends 26ft truck for 161+ containers', () => {
      const result = service.calculateTruckSizeFromCount(200);
      expect(result.recommendedSize).toBe('26ft');
    });

    it('recommends 26ft truck for very large counts', () => {
      const result = service.calculateTruckSizeFromCount(1000);
      expect(result.recommendedSize).toBe('26ft');
    });

    it('returns low confidence for small container counts', () => {
      const result = service.calculateTruckSizeFromCount(2);
      expect(result.confidence).toBe('low');
    });

    it('returns medium confidence for moderate container counts', () => {
      const result = service.calculateTruckSizeFromCount(5);
      expect(result.confidence).toBe('medium');
    });

    it('returns high confidence for large container counts', () => {
      const result = service.calculateTruckSizeFromCount(50);
      expect(result.confidence).toBe('high');
    });

    it('handles edge case of exactly 20 containers (boundary)', () => {
      const result = service.calculateTruckSizeFromCount(20);
      expect(result.recommendedSize).toBe('10ft');
    });

    it('handles edge case of exactly 21 containers (boundary)', () => {
      const result = service.calculateTruckSizeFromCount(21);
      expect(result.recommendedSize).toBe('12ft');
    });

    it('handles zero containers', () => {
      const result = service.calculateTruckSizeFromCount(0);
      expect(result.recommendedSize).toBe('10ft');
      expect(result.confidence).toBe('low');
    });
  });

  describe('getRecommendedTruckSize', () => {
    it('returns recommendation based on containers at source location', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: 'location-1',
      });

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 45 }]);

      const result = await service.getRecommendedTruckSize('user-1', 'project-1');

      expect(result.recommendedSize).toBe('15ft');
      expect(result.containerCount).toBe(45);
    });

    it('counts all user containers when no source location', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: null,
      });

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 75 }]);

      const result = await service.getRecommendedTruckSize('user-1', 'project-1');

      expect(result.recommendedSize).toBe('17ft');
      expect(result.containerCount).toBe(75);
    });

    it('throws error when project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      await expect(service.getRecommendedTruckSize('user-1', 'project-1')).rejects.toThrow(
        'Moving project not found'
      );
    });

    it('handles zero container count', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: 'location-1',
      });

      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 0 }]);

      const result = await service.getRecommendedTruckSize('user-1', 'project-1');

      expect(result.recommendedSize).toBe('10ft');
      expect(result.confidence).toBe('low');
    });
  });

  describe('getQuotes', () => {
    it('returns quotes for a project', async () => {
      const mockQuotes = [
        { id: 'quote-1', provider: 'uhaul', totalPrice: '150.00' },
        { id: 'quote-2', provider: 'penske', totalPrice: '175.00' },
      ];

      mockDb.query.truckRentalQuotes.findMany.mockResolvedValue(mockQuotes);

      const result = await service.getQuotes('project-1');

      expect(result).toEqual(mockQuotes);
    });

    it('returns empty array when no quotes exist', async () => {
      mockDb.query.truckRentalQuotes.findMany.mockResolvedValue([]);

      const result = await service.getQuotes('project-1');

      expect(result).toEqual([]);
    });
  });

  describe('getQuote', () => {
    it('returns a specific quote', async () => {
      const mockQuote = { id: 'quote-1', provider: 'uhaul', totalPrice: '150.00' };
      mockDb.query.truckRentalQuotes.findFirst.mockResolvedValue(mockQuote);

      const result = await service.getQuote('quote-1');

      expect(result).toEqual(mockQuote);
    });

    it('returns null when quote not found', async () => {
      mockDb.query.truckRentalQuotes.findFirst.mockResolvedValue(null);

      const result = await service.getQuote('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('selectQuote', () => {
    it('selects a quote and unselects others', async () => {
      const mockQuote = {
        id: 'quote-1',
        projectId: 'project-1',
        isSelected: false,
      };

      mockDb.query.truckRentalQuotes.findFirst.mockResolvedValue(mockQuote);
      mockDb.update.mockReturnThis();
      mockDb.set.mockReturnThis();
      mockDb.where.mockReturnThis();
      mockDb.returning.mockResolvedValue([{ ...mockQuote, isSelected: true }]);

      const result = await service.selectQuote('quote-1');

      expect(result?.isSelected).toBe(true);
      expect(mockDb.update).toHaveBeenCalledTimes(2); // Once to unselect all, once to select
    });

    it('returns null when quote not found', async () => {
      mockDb.query.truckRentalQuotes.findFirst.mockResolvedValue(null);

      const result = await service.selectQuote('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('getQuoteComparison', () => {
    it('returns null when no quotes exist', async () => {
      mockDb.query.truckRentalQuotes.findMany.mockResolvedValue([]);

      const result = await service.getQuoteComparison('user-1', 'project-1');

      expect(result).toBeNull();
    });

    it('returns comparison with cheapest quote', async () => {
      const mockQuotes = [
        { id: 'quote-1', provider: 'uhaul', totalPrice: '150.00', isAvailable: true, createdAt: new Date() },
        { id: 'quote-2', provider: 'penske', totalPrice: '125.00', isAvailable: true, createdAt: new Date() },
        { id: 'quote-3', provider: 'budget', totalPrice: '175.00', isAvailable: true, createdAt: new Date() },
      ];

      mockDb.query.truckRentalQuotes.findMany.mockResolvedValue(mockQuotes);
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: 'location-1',
      });
      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 50 }]);

      const result = await service.getQuoteComparison('user-1', 'project-1');

      expect(result?.cheapestQuote?.id).toBe('quote-2');
      expect(result?.quotes.length).toBe(3);
    });

    it('excludes unavailable quotes from cheapest calculation', async () => {
      const mockQuotes = [
        { id: 'quote-1', provider: 'uhaul', totalPrice: '150.00', isAvailable: false, createdAt: new Date() },
        { id: 'quote-2', provider: 'penske', totalPrice: '175.00', isAvailable: true, createdAt: new Date() },
      ];

      mockDb.query.truckRentalQuotes.findMany.mockResolvedValue(mockQuotes);
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: null,
      });
      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 50 }]);

      const result = await service.getQuoteComparison('user-1', 'project-1');

      expect(result?.cheapestQuote?.id).toBe('quote-2');
    });

    it('returns null cheapestQuote when all quotes unavailable', async () => {
      const mockQuotes = [
        { id: 'quote-1', provider: 'uhaul', totalPrice: '150.00', isAvailable: false, createdAt: new Date() },
        { id: 'quote-2', provider: 'penske', totalPrice: '175.00', isAvailable: false, createdAt: new Date() },
      ];

      mockDb.query.truckRentalQuotes.findMany.mockResolvedValue(mockQuotes);
      mockDb.query.movingProjects.findFirst.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: null,
      });
      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue([{ count: 50 }]);

      const result = await service.getQuoteComparison('user-1', 'project-1');

      expect(result?.cheapestQuote).toBeNull();
    });
  });

  describe('hasValidQuotes', () => {
    it('returns true when valid quotes exist', async () => {
      const futureDate = new Date();
      futureDate.setHours(futureDate.getHours() + 12);

      mockDb.query.truckRentalQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', isAvailable: true, expiresAt: futureDate },
      ]);

      const result = await service.hasValidQuotes('project-1');

      expect(result).toBe(true);
    });

    it('returns false when all quotes expired', async () => {
      const pastDate = new Date();
      pastDate.setHours(pastDate.getHours() - 12);

      mockDb.query.truckRentalQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', isAvailable: true, expiresAt: pastDate },
      ]);

      const result = await service.hasValidQuotes('project-1');

      expect(result).toBe(false);
    });

    it('returns false when all quotes unavailable', async () => {
      mockDb.query.truckRentalQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', isAvailable: false, expiresAt: null },
      ]);

      const result = await service.hasValidQuotes('project-1');

      expect(result).toBe(false);
    });

    it('returns false when no quotes exist', async () => {
      mockDb.query.truckRentalQuotes.findMany.mockResolvedValue([]);

      const result = await service.hasValidQuotes('project-1');

      expect(result).toBe(false);
    });

    it('returns true when quote has no expiration', async () => {
      mockDb.query.truckRentalQuotes.findMany.mockResolvedValue([
        { id: 'quote-1', isAvailable: true, expiresAt: null },
      ]);

      const result = await service.hasValidQuotes('project-1');

      expect(result).toBe(true);
    });
  });

  describe('deleteQuotes', () => {
    it('deletes all quotes for a project', async () => {
      mockDb.delete.mockReturnThis();
      mockDb.where.mockResolvedValue([]);

      await service.deleteQuotes('project-1');

      expect(mockDb.delete).toHaveBeenCalled();
    });
  });

  describe('trackBookingClick', () => {
    it('tracks click and returns quote with tracking ID', async () => {
      const mockQuote = {
        id: 'quote-1',
        projectId: 'project-1',
        provider: 'uhaul',
        bookingUrl: 'https://uhaul.com/book',
        affiliateParams: null,
      };

      mockDb.query.truckRentalQuotes.findFirst.mockResolvedValue(mockQuote);
      mockDb.update.mockReturnThis();
      mockDb.set.mockReturnThis();
      mockDb.where.mockReturnThis();
      mockDb.returning.mockResolvedValue([{ ...mockQuote, clickedAt: new Date() }]);

      const result = await service.trackBookingClick('quote-1', 'user-1', {
        deviceType: 'desktop',
      });

      expect(result).not.toBeNull();
      expect(result?.trackingId).toBeDefined();
      expect(result?.quote.clickedAt).toBeDefined();
    });

    it('returns null when quote not found', async () => {
      mockDb.query.truckRentalQuotes.findFirst.mockResolvedValue(null);

      const result = await service.trackBookingClick('nonexistent', 'user-1');

      expect(result).toBeNull();
    });
  });

  describe('TRUCK_SIZE_RECOMMENDATIONS constant', () => {
    it('has all expected truck sizes', () => {
      const sizes = Object.keys(TRUCK_SIZE_RECOMMENDATIONS);
      expect(sizes).toContain('10ft');
      expect(sizes).toContain('12ft');
      expect(sizes).toContain('15ft');
      expect(sizes).toContain('17ft');
      expect(sizes).toContain('20ft');
      expect(sizes).toContain('22ft');
      expect(sizes).toContain('26ft');
    });

    it('has non-overlapping box ranges', () => {
      const sizes = Object.values(TRUCK_SIZE_RECOMMENDATIONS);

      for (let i = 0; i < sizes.length - 1; i++) {
        expect(sizes[i].maxBoxes).toBeLessThan(sizes[i + 1].minBoxes);
      }
    });

    it('has descriptions for all sizes', () => {
      Object.values(TRUCK_SIZE_RECOMMENDATIONS).forEach((config) => {
        expect(config.description).toBeTruthy();
        expect(config.rooms).toBeTruthy();
      });
    });
  });
});
