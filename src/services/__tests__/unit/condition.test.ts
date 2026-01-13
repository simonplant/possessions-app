/**
 * ConditionService unit tests
 * C4-001: Condition tracking service - Before/after photos over time
 */

import { ConditionService } from '@/services/condition';
import { ItemCondition } from '@/db/schema/items';

// Mock the HistoryService
jest.mock('@/services/history', () => ({
  HistoryService: jest.fn().mockImplementation(() => ({
    recordConditionUpdated: jest.fn().mockResolvedValue({
      id: 'history-event-1',
      itemId: 'item-1',
      eventType: 'condition_updated',
      previousState: 'good',
      newState: 'fair',
      createdAt: new Date(),
    }),
    getItemHistoryPaginated: jest.fn().mockResolvedValue({
      events: [],
      total: 0,
      hasMore: false,
    }),
  })),
}));

// Mock the database
const mockDb = {
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  returning: jest.fn(),
  orderBy: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  offset: jest.fn().mockReturnThis(),
};

describe('ConditionService', () => {
  let service: ConditionService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ConditionService(mockDb as never);
  });

  describe('updateCondition', () => {
    it('updates item condition and records history event', async () => {
      const mockItem = {
        id: 'item-1',
        condition: 'good' as ItemCondition,
        conditionPhotos: [],
      };
      const mockUpdatedItem = {
        ...mockItem,
        condition: 'fair' as ItemCondition,
      };

      // First select returns current item
      mockDb.where.mockResolvedValueOnce([mockItem]);
      // Update returns updated item
      mockDb.returning.mockResolvedValueOnce([mockUpdatedItem]);

      const result = await service.updateCondition({
        itemId: 'item-1',
        condition: 'fair',
        actorId: 'user-1',
      });

      expect(result.item.condition).toBe('fair');
      expect(result.historyEvent).toBeDefined();
      expect(mockDb.update).toHaveBeenCalled();
    });

    it('throws error when item not found', async () => {
      mockDb.where.mockResolvedValueOnce([]);

      await expect(
        service.updateCondition({
          itemId: 'nonexistent',
          condition: 'good',
        })
      ).rejects.toThrow('Item not found: nonexistent');
    });

    it('adds photo to conditionPhotos when provided', async () => {
      const mockItem = {
        id: 'item-1',
        condition: 'good' as ItemCondition,
        conditionPhotos: [],
      };
      const mockUpdatedItem = {
        ...mockItem,
        condition: 'fair' as ItemCondition,
        conditionPhotos: [
          {
            url: 'https://example.com/photo.jpg',
            takenAt: expect.any(String),
            condition: 'fair',
            notes: 'Minor wear visible',
          },
        ],
      };

      mockDb.where.mockResolvedValueOnce([mockItem]);
      mockDb.returning.mockResolvedValueOnce([mockUpdatedItem]);

      const result = await service.updateCondition({
        itemId: 'item-1',
        condition: 'fair',
        photoUrl: 'https://example.com/photo.jpg',
        notes: 'Minor wear visible',
        actorId: 'user-1',
      });

      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          condition: 'fair',
          conditionPhotos: expect.arrayContaining([
            expect.objectContaining({
              url: 'https://example.com/photo.jpg',
              condition: 'fair',
              notes: 'Minor wear visible',
            }),
          ]),
        })
      );
      expect(result.item).toEqual(mockUpdatedItem);
    });

    it('preserves existing condition photos when adding new one', async () => {
      const existingPhoto = {
        url: 'https://example.com/old-photo.jpg',
        takenAt: '2024-01-01T00:00:00.000Z',
        condition: 'excellent' as ItemCondition,
      };
      const mockItem = {
        id: 'item-1',
        condition: 'excellent' as ItemCondition,
        conditionPhotos: [existingPhoto],
      };

      mockDb.where.mockResolvedValueOnce([mockItem]);
      mockDb.returning.mockResolvedValueOnce([
        {
          ...mockItem,
          condition: 'good' as ItemCondition,
          conditionPhotos: [
            existingPhoto,
            {
              url: 'https://example.com/new-photo.jpg',
              takenAt: expect.any(String),
              condition: 'good',
            },
          ],
        },
      ]);

      await service.updateCondition({
        itemId: 'item-1',
        condition: 'good',
        photoUrl: 'https://example.com/new-photo.jpg',
      });

      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          conditionPhotos: expect.arrayContaining([
            expect.objectContaining({
              url: 'https://example.com/old-photo.jpg',
            }),
            expect.objectContaining({
              url: 'https://example.com/new-photo.jpg',
            }),
          ]),
        })
      );
    });
  });

  describe('getItemCondition', () => {
    it('returns current condition and photos', async () => {
      const mockItem = {
        id: 'item-1',
        condition: 'good' as ItemCondition,
        conditionPhotos: [
          {
            url: 'https://example.com/photo.jpg',
            takenAt: '2024-01-01T00:00:00.000Z',
            condition: 'good' as ItemCondition,
          },
        ],
      };

      mockDb.where.mockResolvedValueOnce([mockItem]);

      const result = await service.getItemCondition('item-1');

      expect(result.condition).toBe('good');
      expect(result.photos).toHaveLength(1);
      expect(result.degradationTrend).toBeDefined();
    });

    it('throws error when item not found', async () => {
      mockDb.where.mockResolvedValueOnce([]);

      await expect(service.getItemCondition('nonexistent')).rejects.toThrow(
        'Item not found: nonexistent'
      );
    });

    it('returns null condition when not set', async () => {
      const mockItem = {
        id: 'item-1',
        condition: null,
        conditionPhotos: [],
      };

      mockDb.where.mockResolvedValueOnce([mockItem]);

      const result = await service.getItemCondition('item-1');

      expect(result.condition).toBeNull();
      expect(result.photos).toEqual([]);
    });
  });

  describe('getConditionTimeline', () => {
    it('returns condition history events', async () => {
      const mockEvents = [
        {
          id: 'event-1',
          eventType: 'condition_updated',
          previousState: 'good',
          newState: 'fair',
          createdAt: new Date(),
        },
      ];

      // Re-mock HistoryService for this test
      const mockHistoryService = {
        getItemHistoryPaginated: jest.fn().mockResolvedValue({
          events: mockEvents,
          total: 1,
          hasMore: false,
        }),
        recordConditionUpdated: jest.fn(),
      };

      // Access private historyService
      (service as unknown as { historyService: typeof mockHistoryService }).historyService =
        mockHistoryService;

      const result = await service.getConditionTimeline('item-1', {
        limit: 10,
        offset: 0,
      });

      expect(result.events).toEqual(mockEvents);
      expect(result.total).toBe(1);
      expect(result.hasMore).toBe(false);
    });
  });

  describe('getConditionValueMultiplier', () => {
    it('returns correct multiplier for each condition', () => {
      expect(service.getConditionValueMultiplier('new')).toBe(1.0);
      expect(service.getConditionValueMultiplier('excellent')).toBe(0.95);
      expect(service.getConditionValueMultiplier('good')).toBe(0.85);
      expect(service.getConditionValueMultiplier('fair')).toBe(0.65);
      expect(service.getConditionValueMultiplier('poor')).toBe(0.35);
    });

    it('returns default multiplier for null condition', () => {
      expect(service.getConditionValueMultiplier(null)).toBe(0.85);
    });
  });

  describe('getEstimatedResaleValue', () => {
    it('calculates resale value based on condition', async () => {
      const mockItem = {
        id: 'item-1',
        condition: 'good' as ItemCondition,
        currentValue: '100.00',
        value: null,
      };

      mockDb.where.mockResolvedValueOnce([mockItem]);

      const result = await service.getEstimatedResaleValue('item-1');

      expect(result.baseValue).toBe(100);
      expect(result.conditionMultiplier).toBe(0.85);
      expect(result.estimatedValue).toBe(85);
      expect(result.condition).toBe('good');
    });

    it('uses value field when currentValue is null', async () => {
      const mockItem = {
        id: 'item-1',
        condition: 'excellent' as ItemCondition,
        currentValue: null,
        value: '200.00',
      };

      mockDb.where.mockResolvedValueOnce([mockItem]);

      const result = await service.getEstimatedResaleValue('item-1');

      expect(result.baseValue).toBe(200);
      expect(result.conditionMultiplier).toBe(0.95);
      expect(result.estimatedValue).toBe(190);
    });

    it('returns 0 when no value set', async () => {
      const mockItem = {
        id: 'item-1',
        condition: 'good' as ItemCondition,
        currentValue: null,
        value: null,
      };

      mockDb.where.mockResolvedValueOnce([mockItem]);

      const result = await service.getEstimatedResaleValue('item-1');

      expect(result.baseValue).toBe(0);
      expect(result.estimatedValue).toBe(0);
    });

    it('throws error when item not found', async () => {
      mockDb.where.mockResolvedValueOnce([]);

      await expect(service.getEstimatedResaleValue('nonexistent')).rejects.toThrow(
        'Item not found: nonexistent'
      );
    });
  });

  describe('addConditionPhoto', () => {
    it('adds photo without changing condition', async () => {
      const mockItem = {
        id: 'item-1',
        condition: 'good' as ItemCondition,
        conditionPhotos: [],
      };
      const mockUpdatedItem = {
        ...mockItem,
        conditionPhotos: [
          {
            url: 'https://example.com/photo.jpg',
            takenAt: expect.any(String),
            condition: 'good',
          },
        ],
      };

      mockDb.where.mockResolvedValueOnce([mockItem]);
      mockDb.returning.mockResolvedValueOnce([mockUpdatedItem]);

      const result = await service.addConditionPhoto({
        itemId: 'item-1',
        photoUrl: 'https://example.com/photo.jpg',
        actorId: 'user-1',
      });

      expect(result.conditionPhotos).toHaveLength(1);
      // Condition should NOT be updated via set call
      expect(mockDb.set).not.toHaveBeenCalledWith(
        expect.objectContaining({
          condition: expect.anything(),
        })
      );
    });

    it('uses "good" as default condition when not set', async () => {
      const mockItem = {
        id: 'item-1',
        condition: null,
        conditionPhotos: [],
      };

      mockDb.where.mockResolvedValueOnce([mockItem]);
      mockDb.returning.mockResolvedValueOnce([
        {
          ...mockItem,
          conditionPhotos: [
            {
              url: 'https://example.com/photo.jpg',
              takenAt: expect.any(String),
              condition: 'good',
            },
          ],
        },
      ]);

      await service.addConditionPhoto({
        itemId: 'item-1',
        photoUrl: 'https://example.com/photo.jpg',
      });

      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          conditionPhotos: expect.arrayContaining([
            expect.objectContaining({
              condition: 'good',
            }),
          ]),
        })
      );
    });

    it('throws error when item not found', async () => {
      mockDb.where.mockResolvedValueOnce([]);

      await expect(
        service.addConditionPhoto({
          itemId: 'nonexistent',
          photoUrl: 'https://example.com/photo.jpg',
        })
      ).rejects.toThrow('Item not found: nonexistent');
    });
  });

  describe('calculateDegradationTrend', () => {
    it('returns unknown when less than 2 events', async () => {
      const mockHistoryService = {
        getItemHistoryPaginated: jest.fn().mockResolvedValue({
          events: [{ id: 'event-1', newState: 'good' }],
          total: 1,
          hasMore: false,
        }),
        recordConditionUpdated: jest.fn(),
      };

      (service as unknown as { historyService: typeof mockHistoryService }).historyService =
        mockHistoryService;

      const result = await service.calculateDegradationTrend('item-1');

      expect(result).toBe('unknown');
    });

    it('returns improving when condition gets better', async () => {
      const mockHistoryService = {
        getItemHistoryPaginated: jest.fn().mockResolvedValue({
          events: [
            { id: 'event-2', newState: 'excellent' },
            { id: 'event-1', newState: 'good' },
          ],
          total: 2,
          hasMore: false,
        }),
        recordConditionUpdated: jest.fn(),
      };

      (service as unknown as { historyService: typeof mockHistoryService }).historyService =
        mockHistoryService;

      const result = await service.calculateDegradationTrend('item-1');

      expect(result).toBe('improving');
    });

    it('returns degrading when condition gets worse', async () => {
      const mockHistoryService = {
        getItemHistoryPaginated: jest.fn().mockResolvedValue({
          events: [
            { id: 'event-2', newState: 'fair' },
            { id: 'event-1', newState: 'good' },
          ],
          total: 2,
          hasMore: false,
        }),
        recordConditionUpdated: jest.fn(),
      };

      (service as unknown as { historyService: typeof mockHistoryService }).historyService =
        mockHistoryService;

      const result = await service.calculateDegradationTrend('item-1');

      expect(result).toBe('degrading');
    });

    it('returns stable when condition unchanged', async () => {
      const mockHistoryService = {
        getItemHistoryPaginated: jest.fn().mockResolvedValue({
          events: [
            { id: 'event-2', newState: 'good' },
            { id: 'event-1', newState: 'good' },
          ],
          total: 2,
          hasMore: false,
        }),
        recordConditionUpdated: jest.fn(),
      };

      (service as unknown as { historyService: typeof mockHistoryService }).historyService =
        mockHistoryService;

      const result = await service.calculateDegradationTrend('item-1');

      expect(result).toBe('stable');
    });
  });

  describe('getItemsNeedingAttention', () => {
    it('returns items with poor and fair condition', async () => {
      const poorItems = [{ id: 'item-1', condition: 'poor' }];
      const fairItems = [{ id: 'item-2', condition: 'fair' }];

      mockDb.offset.mockResolvedValueOnce(poorItems);
      mockDb.offset.mockResolvedValueOnce(fairItems);

      const result = await service.getItemsNeedingAttention('user-1', {
        limit: 20,
      });

      expect(result.items).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it('respects limit parameter', async () => {
      const manyItems = Array(10)
        .fill(null)
        .map((_, i) => ({
          id: `item-${i}`,
          condition: 'poor',
        }));

      mockDb.offset.mockResolvedValueOnce(manyItems);
      mockDb.offset.mockResolvedValueOnce([]);

      const result = await service.getItemsNeedingAttention('user-1', {
        limit: 5,
      });

      expect(result.items).toHaveLength(5);
    });
  });

  describe('condition values for insurance/resale', () => {
    it('returns higher multiplier for better conditions', () => {
      const newMultiplier = service.getConditionValueMultiplier('new');
      const excellentMultiplier = service.getConditionValueMultiplier('excellent');
      const goodMultiplier = service.getConditionValueMultiplier('good');
      const fairMultiplier = service.getConditionValueMultiplier('fair');
      const poorMultiplier = service.getConditionValueMultiplier('poor');

      expect(newMultiplier).toBeGreaterThan(excellentMultiplier);
      expect(excellentMultiplier).toBeGreaterThan(goodMultiplier);
      expect(goodMultiplier).toBeGreaterThan(fairMultiplier);
      expect(fairMultiplier).toBeGreaterThan(poorMultiplier);
    });

    it('poor condition has significant value reduction', () => {
      const poorMultiplier = service.getConditionValueMultiplier('poor');
      expect(poorMultiplier).toBeLessThan(0.5);
    });

    it('new condition preserves full value', () => {
      const newMultiplier = service.getConditionValueMultiplier('new');
      expect(newMultiplier).toBe(1.0);
    });
  });
});
