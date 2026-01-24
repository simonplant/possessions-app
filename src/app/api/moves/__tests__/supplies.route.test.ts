/**
 * Tests for supply list generation endpoint - unit tests
 *
 * The calculateSuppliesForItemCount method is tested directly
 * since API route mocking is complex and covered elsewhere.
 */

import { MovingService } from '@/services/moving';

// Minimal mock database that satisfies MovingService constructor
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb: any = {
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  where: jest.fn().mockResolvedValue([{ count: 50 }]),
  insert: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  returning: jest.fn().mockResolvedValue([]),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  delete: jest.fn().mockReturnThis(),
  query: {
    movingProjects: { findFirst: jest.fn(), findMany: jest.fn() },
    movingTasks: { findFirst: jest.fn(), findMany: jest.fn() },
  },
};

describe('Supply List API - Unit Tests', () => {
  let service: MovingService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new MovingService(mockDb);
  });

  describe('calculateSuppliesForItemCount', () => {
    it('generates minimum supplies for 0 items', () => {
      const result = service.calculateSuppliesForItemCount(0);

      expect(result.totalItems).toBe(0);
      expect(result.estimatedBoxes.small).toBeGreaterThanOrEqual(1);
      expect(result.supplies.length).toBeGreaterThan(0);
    });

    it('generates scaled supplies for 50 items', () => {
      const result = service.calculateSuppliesForItemCount(50);

      expect(result.totalItems).toBe(50);
      const totalBoxes =
        result.estimatedBoxes.small +
        result.estimatedBoxes.medium +
        result.estimatedBoxes.large;
      expect(totalBoxes).toBeGreaterThanOrEqual(8);
    });

    it('includes all supply categories', () => {
      const result = service.calculateSuppliesForItemCount(25);

      const categories = new Set(result.supplies.map((s) => s.category));
      expect(categories.has('boxes')).toBe(true);
      expect(categories.has('packing')).toBe(true);
      expect(categories.has('tools')).toBe(true);
      expect(categories.has('miscellaneous')).toBe(true);
    });

    it('includes box type breakdown in estimatedBoxes', () => {
      const result = service.calculateSuppliesForItemCount(100);

      expect(result.estimatedBoxes).toHaveProperty('small');
      expect(result.estimatedBoxes).toHaveProperty('medium');
      expect(result.estimatedBoxes).toHaveProperty('large');
      expect(typeof result.estimatedBoxes.small).toBe('number');
    });

    it('includes notes for important supplies', () => {
      const result = service.calculateSuppliesForItemCount(50);

      const suppliesWithNotes = result.supplies.filter((s) => s.notes);
      expect(suppliesWithNotes.length).toBeGreaterThan(0);
    });
  });

  describe('generateSupplyList', () => {
    it('returns supply list with correct structure', async () => {
      (mockDb.where as jest.Mock).mockResolvedValueOnce([{ count: 30 }]);

      const result = await service.generateSupplyList('user-1', 'location-1');

      expect(result).toHaveProperty('totalItems');
      expect(result).toHaveProperty('supplies');
      expect(result).toHaveProperty('estimatedBoxes');
      expect(Array.isArray(result.supplies)).toBe(true);
    });

    it('uses item count from database query', async () => {
      (mockDb.where as jest.Mock).mockResolvedValueOnce([{ count: 75 }]);

      const result = await service.generateSupplyList('user-1', 'location-1');

      expect(result.totalItems).toBe(75);
    });

    it('handles empty location gracefully', async () => {
      (mockDb.where as jest.Mock).mockResolvedValueOnce([{ count: 0 }]);

      const result = await service.generateSupplyList('user-1', 'location-1');

      expect(result.totalItems).toBe(0);
      expect(result.supplies.length).toBeGreaterThan(0); // Still provides minimum
    });
  });
});
