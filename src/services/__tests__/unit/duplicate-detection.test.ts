/**
 * DuplicateDetectionService unit tests
 * Covers name similarity, confidence scoring, and detection flow
 */

import { DuplicateDetectionService } from '../../duplicate-detection/index';

// Mock the error logger
jest.mock('@/lib/error-logger', () => ({
  logWarning: jest.fn(),
}));

// Mock the database
const mockDb = {
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
};

describe('DuplicateDetectionService', () => {
  let service: DuplicateDetectionService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new DuplicateDetectionService(mockDb as never);
  });

  describe('detectDuplicates', () => {
    it('returns empty result for user with no items', async () => {
      mockDb.where.mockResolvedValue([]);

      const result = await service.detectDuplicates('user-1');

      expect(result.pairs).toHaveLength(0);
      expect(result.totalPairs).toBe(0);
      expect(result.scannedItems).toBe(0);
      expect(result.detectionTimeMs).toBeGreaterThanOrEqual(0);
    });

    it('returns empty result for user with single item', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Laptop',
          category: 'Electronics',
          images: [],
          value: '1000',
          state: 'ACTIVE',
          currentBuildingId: 'bld-1',
          currentLocationId: 'loc-1',
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1');

      expect(result.pairs).toHaveLength(0);
      expect(result.scannedItems).toBe(1);
    });

    it('detects exact name duplicates with high confidence', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Blue Sofa',
          category: 'Furniture',
          images: [],
          value: '500',
          state: 'ACTIVE',
          currentBuildingId: 'bld-1',
          currentLocationId: 'loc-1',
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'Blue Sofa',
          category: 'Furniture',
          images: [],
          value: '500',
          state: 'ACTIVE',
          currentBuildingId: 'bld-1',
          currentLocationId: 'loc-2',
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1');

      expect(result.pairs).toHaveLength(1);
      expect(result.pairs[0].confidence).toBeGreaterThanOrEqual(90);
      expect(result.pairs[0].reasons[0].type).toBe('exact_name');
    });

    it('detects case-insensitive exact name matches', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Kitchen Table',
          category: 'Furniture',
          images: [],
          value: '200',
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'KITCHEN TABLE',
          category: 'Furniture',
          images: [],
          value: '200',
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1');

      expect(result.pairs).toHaveLength(1);
      expect(result.pairs[0].confidence).toBeGreaterThanOrEqual(90);
    });

    it('detects similar names with medium-high confidence', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Samsung TV 55"',
          category: 'Electronics',
          images: [],
          value: '800',
          state: 'ACTIVE',
          currentBuildingId: 'bld-1',
          currentLocationId: 'loc-1',
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'Samsung TV 55 inch',
          category: 'Electronics',
          images: [],
          value: '800',
          state: 'ACTIVE',
          currentBuildingId: 'bld-1',
          currentLocationId: 'loc-2',
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1');

      expect(result.pairs.length).toBeGreaterThanOrEqual(1);
      expect(result.pairs[0].confidence).toBeGreaterThanOrEqual(70);
      expect(result.pairs[0].reasons[0].type).toBe('name_similarity');
    });

    it('excludes terminal state items (SOLD, DONATED, DISPOSED)', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Old Laptop',
          category: 'Electronics',
          images: [],
          value: '100',
          state: 'SOLD',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'Old Laptop',
          category: 'Electronics',
          images: [],
          value: '100',
          state: 'ACTIVE',
          currentBuildingId: 'bld-1',
          currentLocationId: 'loc-1',
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1');

      // Only active item scanned, no pairs
      expect(result.scannedItems).toBe(1);
      expect(result.pairs).toHaveLength(0);
    });

    it('sorts pairs by confidence (highest first)', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Coffee Maker',
          category: 'Kitchen',
          images: [],
          value: '50',
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'Coffee Maker', // Exact match
          category: 'Kitchen',
          images: [],
          value: '50',
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-3',
          name: 'Coffee Machine', // Similar but not exact
          category: 'Kitchen',
          images: [],
          value: '50',
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1', { minConfidence: 50 });

      // Should have at least 1 pair
      expect(result.pairs.length).toBeGreaterThanOrEqual(1);

      // If multiple pairs, should be sorted by confidence desc
      if (result.pairs.length > 1) {
        expect(result.pairs[0].confidence).toBeGreaterThanOrEqual(
          result.pairs[1].confidence
        );
      }
    });

    it('respects minConfidence option', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Desk Lamp',
          category: 'Lighting',
          images: [],
          value: '30',
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'Desk Lamp', // Exact match
          category: 'Lighting',
          images: [],
          value: '30',
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1', { minConfidence: 95 });

      // High threshold should still capture exact matches
      expect(result.pairs.length).toBeGreaterThanOrEqual(1);
      expect(result.pairs[0].confidence).toBeGreaterThanOrEqual(95);
    });

    it('respects limit option', async () => {
      const manyItems = Array.from({ length: 20 }, (_, i) => ({
        id: `item-${i}`,
        name: 'Duplicate Item',
        category: 'Test',
        images: [],
        value: '10',
        state: 'ACTIVE',
        currentBuildingId: null,
        currentLocationId: null,
        createdAt: new Date(),
      }));

      mockDb.where.mockResolvedValue(manyItems);

      const result = await service.detectDuplicates('user-1', { limit: 5 });

      expect(result.pairs).toHaveLength(5);
      expect(result.totalPairs).toBeGreaterThan(5); // More exist but limited
    });

    it('includes detection time in result', async () => {
      mockDb.where.mockResolvedValue([]);

      const result = await service.detectDuplicates('user-1');

      expect(typeof result.detectionTimeMs).toBe('number');
      expect(result.detectionTimeMs).toBeGreaterThanOrEqual(0);
    });

    it('throws error for invalid userId', async () => {
      await expect(service.detectDuplicates('')).rejects.toThrow(
        'Invalid userId'
      );

      await expect(service.detectDuplicates(null as unknown as string)).rejects.toThrow(
        'Invalid userId'
      );
    });

    it('applies same location penalty (items at same spot less likely duplicates)', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Bookshelf',
          category: 'Furniture',
          images: [],
          value: '100',
          state: 'ACTIVE',
          currentBuildingId: 'bld-1',
          currentLocationId: 'loc-same', // Same location
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'Bookshelf',
          category: 'Furniture',
          images: [],
          value: '100',
          state: 'ACTIVE',
          currentBuildingId: 'bld-1',
          currentLocationId: 'loc-same', // Same location
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1');

      // Still detected but with penalty applied
      expect(result.pairs).toHaveLength(1);
      // Confidence should be reduced by location penalty (from ~95 to ~85)
      expect(result.pairs[0].confidence).toBeLessThan(95);
    });

    it('applies same category bonus', async () => {
      // Test with category match vs without
      const itemsWithCategory = [
        {
          id: 'item-1',
          name: 'Lamp',
          category: 'Lighting',
          images: [],
          value: '50',
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'Lamp',
          category: 'Lighting', // Same category
          images: [],
          value: '50',
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: 'loc-2',
          createdAt: new Date(),
        },
      ];

      mockDb.where.mockResolvedValue(itemsWithCategory);
      const resultWithCategory = await service.detectDuplicates('user-1');

      const itemsWithoutCategory = [
        {
          id: 'item-3',
          name: 'Lamp',
          category: 'Lighting',
          images: [],
          value: '50',
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-4',
          name: 'Lamp',
          category: 'Electronics', // Different category
          images: [],
          value: '50',
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: 'loc-2',
          createdAt: new Date(),
        },
      ];

      mockDb.where.mockResolvedValue(itemsWithoutCategory);
      const resultWithoutCategory = await service.detectDuplicates('user-1');

      // Same category should have higher or equal confidence
      expect(resultWithCategory.pairs[0].confidence).toBeGreaterThanOrEqual(
        resultWithoutCategory.pairs[0].confidence
      );
    });
  });

  describe('getDuplicateCount', () => {
    it('returns count of duplicate pairs', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Toaster',
          category: 'Kitchen',
          images: [],
          value: '30',
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'Toaster',
          category: 'Kitchen',
          images: [],
          value: '30',
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
      ]);

      const count = await service.getDuplicateCount('user-1');

      expect(count).toBe(1);
    });

    it('returns 0 for no duplicates', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Unique Item',
          category: 'Other',
          images: [],
          value: '10',
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
      ]);

      const count = await service.getDuplicateCount('user-1');

      expect(count).toBe(0);
    });

    it('respects minConfidence option', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Similar Thing',
          category: null,
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'Similar Stuff', // Somewhat similar
          category: null,
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
      ]);

      const highThresholdCount = await service.getDuplicateCount('user-1', {
        minConfidence: 90,
      });
      const lowThresholdCount = await service.getDuplicateCount('user-1', {
        minConfidence: 50,
      });

      // Low threshold should find more or equal pairs
      expect(lowThresholdCount).toBeGreaterThanOrEqual(highThresholdCount);
    });
  });

  describe('name similarity edge cases', () => {
    it('handles empty names gracefully', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: '',
          category: null,
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: '',
          category: null,
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1');

      // Empty strings are "exact matches" but edge case
      expect(result.pairs.length).toBeGreaterThanOrEqual(0);
    });

    it('handles very long names', async () => {
      const longName = 'A'.repeat(500);
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: longName,
          category: null,
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: longName,
          category: null,
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1');

      expect(result.pairs).toHaveLength(1);
      expect(result.pairs[0].confidence).toBeGreaterThanOrEqual(90);
    });

    it('handles special characters in names', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'TV (55") - Samsung',
          category: 'Electronics',
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'TV (55") - Samsung',
          category: 'Electronics',
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1');

      expect(result.pairs).toHaveLength(1);
      expect(result.pairs[0].confidence).toBeGreaterThanOrEqual(90);
    });

    it('detects substring containment as similar', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Samsung TV',
          category: 'Electronics',
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'Samsung TV 55 inch 4K UHD',
          category: 'Electronics',
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1');

      // Should detect similarity due to containment
      expect(result.pairs.length).toBeGreaterThanOrEqual(1);
      expect(result.pairs[0].confidence).toBeGreaterThanOrEqual(70);
    });

    it('detects word overlap as similar', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Kitchen Mixer Pro',
          category: 'Kitchen',
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'Kitchen Mixer Deluxe',
          category: 'Kitchen',
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
      ]);

      // Use lower threshold - word overlap boosts similarity
      const result = await service.detectDuplicates('user-1', { minConfidence: 50 });

      // Should detect due to "Kitchen" and "Mixer" overlap (2/4 words = 50% Jaccard)
      expect(result.pairs.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('photo similarity placeholder', () => {
    it('handles includePhotoSimilarity option', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Chair',
          category: 'Furniture',
          images: ['photo1.jpg'],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'Chair',
          category: 'Furniture',
          images: ['photo2.jpg'],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1', {
        includePhotoSimilarity: true,
      });

      // Should still work, photo similarity is placeholder
      expect(result.pairs).toHaveLength(1);
    });

    it('does not add photo similarity reason when disabled', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Desk',
          category: 'Furniture',
          images: ['desk1.jpg'],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'Desk',
          category: 'Furniture',
          images: ['desk2.jpg'],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1', {
        includePhotoSimilarity: false,
      });

      expect(result.pairs).toHaveLength(1);
      // No photo_similarity reason should exist
      const photoReason = result.pairs[0].reasons.find(
        (r) => r.type === 'photo_similarity'
      );
      expect(photoReason).toBeUndefined();
    });
  });

  describe('DuplicateItemInfo structure', () => {
    it('returns properly formatted item info', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Test Item',
          category: 'Test',
          images: ['img1.jpg', 'img2.jpg'],
          value: '150.50',
          state: 'ACTIVE',
          currentBuildingId: 'bld-1',
          currentLocationId: 'loc-1',
          createdAt: new Date('2024-01-01'),
        },
        {
          id: 'item-2',
          name: 'Test Item',
          category: 'Test',
          images: null,
          value: null,
          state: 'PACKED',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date('2024-01-02'),
        },
      ]);

      const result = await service.detectDuplicates('user-1');

      expect(result.pairs).toHaveLength(1);

      const { item1, item2 } = result.pairs[0];

      // Check item1 structure
      expect(item1.id).toBe('item-1');
      expect(item1.name).toBe('Test Item');
      expect(item1.category).toBe('Test');
      expect(item1.images).toEqual(['img1.jpg', 'img2.jpg']);
      expect(item1.value).toBe('150.50');
      expect(item1.state).toBe('ACTIVE');
      expect(item1.currentBuildingId).toBe('bld-1');
      expect(item1.currentLocationId).toBe('loc-1');
      expect(item1.createdAt).toBeInstanceOf(Date);

      // Check item2 with null values
      expect(item2.id).toBe('item-2');
      expect(item2.images).toEqual([]); // null converted to []
      expect(item2.value).toBeNull();
      expect(item2.currentBuildingId).toBeNull();
    });
  });

  describe('DuplicatePair structure', () => {
    it('returns properly formatted pair with confidence and reasons', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Identical Name',
          category: 'Same',
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          name: 'Identical Name',
          category: 'Same',
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1');

      expect(result.pairs).toHaveLength(1);

      const pair = result.pairs[0];
      expect(pair).toHaveProperty('item1');
      expect(pair).toHaveProperty('item2');
      expect(pair).toHaveProperty('confidence');
      expect(pair).toHaveProperty('reasons');

      expect(typeof pair.confidence).toBe('number');
      expect(pair.confidence).toBeGreaterThanOrEqual(0);
      expect(pair.confidence).toBeLessThanOrEqual(100);

      expect(Array.isArray(pair.reasons)).toBe(true);
      expect(pair.reasons.length).toBeGreaterThan(0);

      const reason = pair.reasons[0];
      expect(reason).toHaveProperty('type');
      expect(reason).toHaveProperty('description');
      expect(reason).toHaveProperty('score');
      expect(['exact_name', 'name_similarity', 'photo_similarity']).toContain(
        reason.type
      );
    });
  });

  describe('performance considerations', () => {
    it('handles large number of items', async () => {
      // Generate 100 items (would result in 4950 pair comparisons)
      const manyItems = Array.from({ length: 100 }, (_, i) => ({
        id: `item-${i}`,
        name: `Item ${i}`,
        category: 'Test',
        images: [],
        value: '10',
        state: 'ACTIVE',
        currentBuildingId: null,
        currentLocationId: null,
        createdAt: new Date(),
      }));

      mockDb.where.mockResolvedValue(manyItems);

      const startTime = Date.now();
      const result = await service.detectDuplicates('user-1');
      const endTime = Date.now();

      expect(result.scannedItems).toBe(100);
      // Should complete quickly even with many items
      expect(endTime - startTime).toBeLessThan(5000); // 5 second timeout
    });

    it('does not create duplicate pairs (A-B and B-A)', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'item-A',
          name: 'Same Name',
          category: null,
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
        {
          id: 'item-B',
          name: 'Same Name',
          category: null,
          images: [],
          value: null,
          state: 'ACTIVE',
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date(),
        },
      ]);

      const result = await service.detectDuplicates('user-1');

      // Should only have one pair, not two (A-B but not B-A)
      expect(result.pairs).toHaveLength(1);
      expect(result.totalPairs).toBe(1);
    });
  });

  describe('integration scenarios', () => {
    it('full detection workflow', async () => {
      mockDb.where.mockResolvedValue([
        {
          id: 'laptop-1',
          name: 'MacBook Pro 14"',
          category: 'Electronics',
          images: ['macbook1.jpg'],
          value: '2000',
          state: 'ACTIVE',
          currentBuildingId: 'home-1',
          currentLocationId: 'office',
          createdAt: new Date('2024-01-01'),
        },
        {
          id: 'laptop-2',
          name: 'MacBook Pro 14 inch',
          category: 'Electronics',
          images: ['macbook2.jpg'],
          value: '2000',
          state: 'ACTIVE',
          currentBuildingId: 'home-1',
          currentLocationId: 'bedroom',
          createdAt: new Date('2024-03-01'),
        },
        {
          id: 'chair-1',
          name: 'Office Chair',
          category: 'Furniture',
          images: [],
          value: '300',
          state: 'ACTIVE',
          currentBuildingId: 'home-1',
          currentLocationId: 'office',
          createdAt: new Date('2024-02-01'),
        },
        {
          id: 'old-laptop',
          name: 'MacBook Pro 14"',
          category: 'Electronics',
          images: [],
          value: '500',
          state: 'SOLD', // Terminal state - should be excluded
          currentBuildingId: null,
          currentLocationId: null,
          createdAt: new Date('2023-01-01'),
        },
      ]);

      const result = await service.detectDuplicates('user-1', {
        minConfidence: 70,
      });

      // Should find laptop-1 and laptop-2 as duplicates
      expect(result.scannedItems).toBe(3); // Excludes SOLD item
      expect(result.pairs.length).toBeGreaterThanOrEqual(1);

      // The MacBook pair should be detected
      const macbookPair = result.pairs.find(
        (p) =>
          (p.item1.name.includes('MacBook') && p.item2.name.includes('MacBook'))
      );
      expect(macbookPair).toBeDefined();
      expect(macbookPair!.confidence).toBeGreaterThanOrEqual(70);
    });
  });
});
