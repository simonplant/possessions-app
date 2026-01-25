/**
 * FullserviceMoverQuoteService Tests
 * MOV-INT-003: Full-service mover integration
 */
import { FullserviceMoverQuoteService } from '@/services/fullservice-mover-quote';
import {
  MOVER_PROVIDER_INFO,
  SERVICE_LEVELS,
  MOVE_TYPE_THRESHOLDS,
} from '@/db/schema';

// Mock database
const mockDb = {
  query: {
    movingProjects: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    fullserviceMoverQuotes: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    items: {
      findMany: jest.fn(),
    },
    containers: {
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
    getPartnerBySlug: jest.fn().mockResolvedValue(null),
    createPartner: jest.fn().mockResolvedValue({ id: 'partner-1', slug: 'movinghelper' }),
    trackClick: jest.fn().mockResolvedValue({ id: 'click-1' }),
    checkRateLimit: jest.fn().mockResolvedValue(true),
    executeWithRetry: jest.fn().mockImplementation((fn) => fn()),
  })),
}));

describe('FullserviceMoverQuoteService', () => {
  let service: FullserviceMoverQuoteService;

  beforeEach(() => {
    jest.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new FullserviceMoverQuoteService(mockDb as any);
  });

  describe('classifyMoveType', () => {
    it('classifies as local for moves under 50 miles', () => {
      expect(service.classifyMoveType(25, false)).toBe('local');
      expect(service.classifyMoveType(50, false)).toBe('local');
    });

    it('classifies as long_distance for moves over 50 miles', () => {
      expect(service.classifyMoveType(51, false)).toBe('long_distance');
      expect(service.classifyMoveType(200, false)).toBe('long_distance');
    });

    it('classifies as interstate when crossing state boundary', () => {
      expect(service.classifyMoveType(25, true)).toBe('interstate');
      expect(service.classifyMoveType(200, true)).toBe('interstate');
    });

    it('defaults to local when distance is null', () => {
      expect(service.classifyMoveType(null, false)).toBe('local');
    });
  });

  describe('estimateDistance', () => {
    it('estimates distance based on zip code prefix difference', async () => {
      // Same prefix - should be 0
      const sameCity = await service.estimateDistance('10001', '10099');
      expect(sameCity).toBe(0);

      // Different prefix - should be proportional (10 prefix diff = 200 miles)
      const different = await service.estimateDistance('10001', '11001');
      expect(different).toBe(200); // 10 prefix diff * 20

      const farther = await service.estimateDistance('10001', '90210');
      expect(farther).toBeGreaterThan(1000); // 80+ prefix diff
    });
  });

  describe('generateInventoryManifest', () => {
    it('generates manifest from items and containers at source location', async () => {
      const project = {
        id: 'project-1',
        userId: 'user-1',
        fromLocationId: 'loc-1',
      };

      const items = [
        { name: 'Chair', category: 'Furniture', weight: { value: 25, unit: 'lbs' } },
        { name: 'Table', category: 'Furniture', weight: { value: 50, unit: 'lbs' } },
        { name: 'Lamp', category: 'Electronics', weight: null },
      ];

      const containers = [
        { name: 'Box 1', type: 'box' },
        { name: 'Box 2', type: 'bin' },
      ];

      mockDb.query.movingProjects.findFirst.mockResolvedValue(project);
      // Mock separate calls for items and containers
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue(items),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue(containers),
          }),
        });

      const manifest = await service.generateInventoryManifest('user-1', 'project-1');

      expect(manifest.itemCount).toBe(3);
      expect(manifest.containerCount).toBe(2);
      expect(manifest.estimatedWeight).toBeGreaterThan(0);
      expect(manifest.generatedAt).toBeInstanceOf(Date);
    });

    it('throws error when project not found', async () => {
      mockDb.query.movingProjects.findFirst.mockResolvedValue(null);

      await expect(service.generateInventoryManifest('user-1', 'invalid')).rejects.toThrow(
        'Moving project not found'
      );
    });
  });

  describe('getQuotes', () => {
    it('returns quotes for a project', async () => {
      const quotes = [
        { id: 'quote-1', projectId: 'project-1', provider: 'movinghelper' },
        { id: 'quote-2', projectId: 'project-1', provider: 'unpakt' },
      ];

      mockDb.query.fullserviceMoverQuotes.findMany.mockResolvedValue(quotes);

      const result = await service.getQuotes('project-1');

      expect(result).toHaveLength(2);
      expect(result[0].provider).toBe('movinghelper');
    });
  });

  describe('getQuote', () => {
    it('returns a specific quote', async () => {
      const quote = { id: 'quote-1', projectId: 'project-1', provider: 'unpakt' };
      mockDb.query.fullserviceMoverQuotes.findFirst.mockResolvedValue(quote);

      const result = await service.getQuote('quote-1');

      expect(result).toEqual(quote);
    });

    it('returns null when quote not found', async () => {
      mockDb.query.fullserviceMoverQuotes.findFirst.mockResolvedValue(undefined);

      const result = await service.getQuote('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('selectQuote', () => {
    it('marks a quote as selected and unselects others', async () => {
      const existingQuote = {
        id: 'quote-1',
        projectId: 'project-1',
        isSelected: false,
      };
      const selectedQuote = { ...existingQuote, isSelected: true };

      mockDb.query.fullserviceMoverQuotes.findFirst.mockResolvedValue(existingQuote);
      // First update (unselect all) returns the update chain, second update (select) returns the selected quote
      mockDb.returning.mockResolvedValue([selectedQuote]);

      const result = await service.selectQuote('quote-1');

      expect(result?.isSelected).toBe(true);
      expect(mockDb.update).toHaveBeenCalled();
    });

    it('returns null when quote not found', async () => {
      mockDb.query.fullserviceMoverQuotes.findFirst.mockResolvedValue(undefined);

      const result = await service.selectQuote('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('trackBookingClick', () => {
    it('tracks click and updates quote timestamp', async () => {
      const quote = {
        id: 'quote-1',
        projectId: 'project-1',
        provider: 'movinghelper' as const,
        bookingUrl: 'https://example.com/book',
        affiliateParams: null,
      };
      const updatedQuote = { ...quote, clickedAt: new Date() };

      mockDb.query.fullserviceMoverQuotes.findFirst.mockResolvedValue(quote);
      mockDb.returning.mockResolvedValue([updatedQuote]);

      const result = await service.trackBookingClick('quote-1', 'user-1', {
        deviceType: 'desktop',
      });

      expect(result?.quote.clickedAt).toBeDefined();
      expect(result?.trackingId).toBeDefined();
    });

    it('returns null when quote not found', async () => {
      mockDb.query.fullserviceMoverQuotes.findFirst.mockResolvedValue(undefined);

      const result = await service.trackBookingClick('nonexistent', 'user-1');

      expect(result).toBeNull();
    });
  });

  describe('requestFollowUp', () => {
    it('marks follow-up as requested', async () => {
      const quote = {
        id: 'quote-1',
        projectId: 'project-1',
        companyName: 'Two Men and a Truck',
      };
      const updatedQuote = { ...quote, followUpRequestedAt: new Date() };

      mockDb.query.fullserviceMoverQuotes.findFirst.mockResolvedValue(quote);
      mockDb.returning.mockResolvedValue([updatedQuote]);

      const result = await service.requestFollowUp('quote-1', {
        phone: '555-1234',
        email: 'test@example.com',
      });

      expect(result?.followUpRequestedAt).toBeDefined();
    });
  });

  describe('completeFollowUp', () => {
    it('marks follow-up as completed', async () => {
      const quote = {
        id: 'quote-1',
        projectId: 'project-1',
        followUpRequestedAt: new Date(),
      };
      const updatedQuote = { ...quote, followUpCompletedAt: new Date() };

      mockDb.query.fullserviceMoverQuotes.findFirst.mockResolvedValue(quote);
      mockDb.returning.mockResolvedValue([updatedQuote]);

      const result = await service.completeFollowUp('quote-1');

      expect(result?.followUpCompletedAt).toBeDefined();
    });
  });

  describe('recordBookingConversion', () => {
    it('records booking conversion with timestamp', async () => {
      const quote = {
        id: 'quote-1',
        projectId: 'project-1',
      };
      const updatedQuote = { ...quote, bookedAt: new Date() };

      mockDb.query.fullserviceMoverQuotes.findFirst.mockResolvedValue(quote);
      mockDb.returning.mockResolvedValue([updatedQuote]);

      const result = await service.recordBookingConversion('quote-1', {
        externalBookingId: 'EXT-123',
        finalPrice: 1500,
      });

      expect(result?.bookedAt).toBeDefined();
    });
  });

  describe('hasValidQuotes', () => {
    it('returns true when valid quotes exist', async () => {
      const quotes = [
        {
          id: 'quote-1',
          isAvailable: true,
          expiresAt: new Date(Date.now() + 86400000), // Tomorrow
        },
      ];

      mockDb.query.fullserviceMoverQuotes.findMany.mockResolvedValue(quotes);

      const result = await service.hasValidQuotes('project-1');

      expect(result).toBe(true);
    });

    it('returns false when no valid quotes exist', async () => {
      const quotes = [
        {
          id: 'quote-1',
          isAvailable: false,
          expiresAt: new Date(Date.now() - 86400000), // Yesterday
        },
      ];

      mockDb.query.fullserviceMoverQuotes.findMany.mockResolvedValue(quotes);

      const result = await service.hasValidQuotes('project-1');

      expect(result).toBe(false);
    });
  });

  describe('deleteQuotes', () => {
    it('deletes all quotes for a project', async () => {
      await service.deleteQuotes('project-1');

      expect(mockDb.delete).toHaveBeenCalled();
    });
  });

  describe('getProviderInfo', () => {
    it('returns provider info for movinghelper', () => {
      const info = service.getProviderInfo('movinghelper');

      expect(info.name).toBe('Moving.com Helper');
      expect(info.supportsLocalMoves).toBe(true);
      expect(info.supportsLongDistanceMoves).toBe(true);
    });

    it('returns provider info for unpakt', () => {
      const info = service.getProviderInfo('unpakt');

      expect(info.name).toBe('Unpakt');
      expect(info.features).toContain('Instant booking');
    });

    it('returns provider info for movingapt', () => {
      const info = service.getProviderInfo('movingapt');

      expect(info.name).toBe('Moving APT');
      expect(info.features).toContain('Flat-rate pricing');
    });
  });

  describe('getAllProviderInfos', () => {
    it('returns all provider infos', () => {
      const infos = service.getAllProviderInfos();

      expect(Object.keys(infos)).toEqual(['movinghelper', 'unpakt', 'movingapt']);
    });
  });

  describe('getServiceLevelInfo', () => {
    it('returns service level info for basic', () => {
      const info = service.getServiceLevelInfo('basic');

      expect(info?.name).toBe('Basic Move');
      expect(info?.typicalServices).toContain('Loading');
    });

    it('returns service level info for premium', () => {
      const info = service.getServiceLevelInfo('premium');

      expect(info?.name).toBe('Premium Move');
      expect(info?.typicalServices).toContain('Full packing');
    });

    it('returns service level info for white_glove', () => {
      const info = service.getServiceLevelInfo('white_glove');

      expect(info?.name).toBe('White Glove Move');
      expect(info?.typicalServices).toContain('Specialty item handling');
    });

    it('returns undefined for unknown service level', () => {
      const info = service.getServiceLevelInfo('unknown');

      expect(info).toBeUndefined();
    });
  });

  describe('getAllServiceLevels', () => {
    it('returns all service levels', () => {
      const levels = service.getAllServiceLevels();

      expect(Object.keys(levels)).toEqual(['basic', 'standard', 'premium', 'white_glove']);
    });
  });
});

describe('Schema Constants', () => {
  describe('MOVER_PROVIDER_INFO', () => {
    it('has all required providers', () => {
      expect(MOVER_PROVIDER_INFO).toHaveProperty('movinghelper');
      expect(MOVER_PROVIDER_INFO).toHaveProperty('unpakt');
      expect(MOVER_PROVIDER_INFO).toHaveProperty('movingapt');
    });

    it('each provider has required fields', () => {
      for (const provider of Object.values(MOVER_PROVIDER_INFO)) {
        expect(provider).toHaveProperty('name');
        expect(provider).toHaveProperty('description');
        expect(provider).toHaveProperty('features');
        expect(provider).toHaveProperty('websiteUrl');
        expect(provider).toHaveProperty('supportsLocalMoves');
        expect(provider).toHaveProperty('supportsLongDistanceMoves');
      }
    });
  });

  describe('SERVICE_LEVELS', () => {
    it('has all required levels', () => {
      expect(SERVICE_LEVELS).toHaveProperty('basic');
      expect(SERVICE_LEVELS).toHaveProperty('standard');
      expect(SERVICE_LEVELS).toHaveProperty('premium');
      expect(SERVICE_LEVELS).toHaveProperty('white_glove');
    });

    it('each level has required fields', () => {
      for (const level of Object.values(SERVICE_LEVELS)) {
        expect(level).toHaveProperty('name');
        expect(level).toHaveProperty('description');
        expect(level).toHaveProperty('typicalServices');
        expect(Array.isArray(level.typicalServices)).toBe(true);
      }
    });
  });

  describe('MOVE_TYPE_THRESHOLDS', () => {
    it('defines local move threshold', () => {
      expect(MOVE_TYPE_THRESHOLDS.LOCAL_MAX_MILES).toBe(50);
    });

    it('defines long distance threshold', () => {
      expect(MOVE_TYPE_THRESHOLDS.LONG_DISTANCE_MIN_MILES).toBe(100);
    });
  });
});
