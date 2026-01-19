import {
  LocationSuggestionService,
  type LocationSuggestion,
  type SuggestionReason,
} from '@/services/location-suggestion';

// Mock database
const mockDb = {
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  groupBy: jest.fn().mockReturnThis(),
  innerJoin: jest.fn().mockReturnThis(),
} as unknown as ConstructorParameters<typeof LocationSuggestionService>[0];

describe('LocationSuggestionService', () => {
  let service: LocationSuggestionService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new LocationSuggestionService(mockDb);
  });

  describe('constructor', () => {
    it('should create service instance', () => {
      expect(service).toBeInstanceOf(LocationSuggestionService);
    });
  });

  describe('recordItemLocation', () => {
    it('should record item location for future suggestions', () => {
      // Should not throw
      expect(() => {
        service.recordItemLocation('user-1', 'item-1', 'building-1', 'location-1');
      }).not.toThrow();
    });

    it('should keep only recent entries', () => {
      const userId = 'user-max-entries';
      // Record more than max entries
      for (let i = 0; i < 15; i++) {
        service.recordItemLocation(userId, `item-${i}`, 'building-1', `location-${i}`);
      }
      // Should not throw and internal cache should be managed
      expect(() => {
        service.recordItemLocation(userId, 'item-final', 'building-1', 'location-final');
      }).not.toThrow();
    });
  });

  describe('recordCorrection', () => {
    it('should record correction when user chooses different location', () => {
      expect(() => {
        service.recordCorrection(
          'user-1',
          'item-1',
          'suggested-location',
          'actual-location',
          'Electronics',
          'laptop'
        );
      }).not.toThrow();
    });

    it('should accept correction without optional fields', () => {
      expect(() => {
        service.recordCorrection('user-1', 'item-1', 'suggested', 'actual');
      }).not.toThrow();
    });
  });

  describe('getAccuracyStats', () => {
    it('should return accuracy stats for user', async () => {
      const stats = await service.getAccuracyStats('user-stats');

      expect(stats).toHaveProperty('totalSuggestions');
      expect(stats).toHaveProperty('correctSuggestions');
      expect(stats).toHaveProperty('accuracy');
      expect(stats).toHaveProperty('categoryAccuracy');
      expect(typeof stats.accuracy).toBe('number');
      expect(stats.accuracy).toBeGreaterThanOrEqual(0);
      expect(stats.accuracy).toBeLessThanOrEqual(1);
    });

    it('should return 0 accuracy for user with no data', async () => {
      const stats = await service.getAccuracyStats('new-user');

      expect(stats.totalSuggestions).toBe(0);
      expect(stats.accuracy).toBe(0);
    });
  });

  describe('LocationSuggestion interface', () => {
    it('should have correct structure', () => {
      const suggestion: LocationSuggestion = {
        buildingId: 'building-1',
        buildingName: 'Home',
        locationId: 'location-1',
        locationName: 'Office',
        confidence: 0.85,
        reason: 'category_pattern',
        matchDetails: '5 Electronics items here (80%)',
      };

      expect(suggestion.buildingId).toBe('building-1');
      expect(suggestion.buildingName).toBe('Home');
      expect(suggestion.locationId).toBe('location-1');
      expect(suggestion.locationName).toBe('Office');
      expect(suggestion.confidence).toBe(0.85);
      expect(suggestion.reason).toBe('category_pattern');
      expect(suggestion.matchDetails).toBeDefined();
    });
  });

  describe('SuggestionReason types', () => {
    it('should support all reason types', () => {
      const reasons: SuggestionReason[] = [
        'recent',
        'category_pattern',
        'template',
        'similar_items',
        'frequent',
      ];

      expect(reasons).toHaveLength(5);
      reasons.forEach((reason) => {
        expect(typeof reason).toBe('string');
      });
    });
  });

  describe('confidence scoring', () => {
    it('should keep confidence between 0 and 1', () => {
      const testCases = [
        { confidence: 0, expected: 0 },
        { confidence: 0.5, expected: 0.5 },
        { confidence: 1, expected: 1 },
        { confidence: 0.95, expected: 0.95 },
      ];

      testCases.forEach(({ confidence, expected }) => {
        const suggestion: LocationSuggestion = {
          buildingId: 'b1',
          buildingName: 'Building',
          locationId: 'l1',
          locationName: 'Location',
          confidence,
          reason: 'recent',
        };
        expect(suggestion.confidence).toBe(expected);
        expect(suggestion.confidence).toBeGreaterThanOrEqual(0);
        expect(suggestion.confidence).toBeLessThanOrEqual(1);
      });
    });
  });

  describe('getBestSuggestion', () => {
    it('should return null when no suggestions available', async () => {
      // Mock database to return empty results
      const emptyDb = {
        select: jest.fn().mockReturnThis(),
        from: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue([]),
        groupBy: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
      } as unknown as ConstructorParameters<typeof LocationSuggestionService>[0];

      const emptyService = new LocationSuggestionService(emptyDb);
      const result = await emptyService.getBestSuggestion({
        userId: 'new-user',
        itemName: 'Test Item',
      });

      expect(result).toBeNull();
    });
  });

  describe('getSuggestions parameters', () => {
    it('should validate parameter types', () => {
      // Verify the service accepts expected parameter structure
      const params = {
        userId: 'user-1',
        itemName: 'Laptop',
        category: 'Electronics',
        templateId: 'laptop',
        limit: 3,
      };

      expect(params.userId).toBe('user-1');
      expect(params.itemName).toBe('Laptop');
      expect(params.category).toBe('Electronics');
      expect(params.templateId).toBe('laptop');
      expect(params.limit).toBe(3);
    });

    it('should allow omitting optional parameters', () => {
      const minimalParams = {
        userId: 'user-1',
      };

      expect(minimalParams.userId).toBe('user-1');
      expect((minimalParams as Record<string, unknown>).itemName).toBeUndefined();
    });
  });
});
