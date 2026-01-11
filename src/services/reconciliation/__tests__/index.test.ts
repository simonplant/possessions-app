/**
 * ReconciliationService unit tests
 */

import { ReconciliationService } from '../index';

// Mock the database
const mockDb = {
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  offset: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  returning: jest.fn(),
  query: {
    items: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    locations: {
      findFirst: jest.fn(),
    },
  },
};

// Mock HistoryService
jest.mock('@/services/history', () => ({
  HistoryService: jest.fn().mockImplementation(() => ({
    recordMoved: jest.fn().mockResolvedValue({}),
  })),
}));

describe('ReconciliationService', () => {
  let service: ReconciliationService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ReconciliationService(mockDb as never);
  });

  describe('getItemsWithUnknownLocation', () => {
    it('returns items with null location for user', async () => {
      const mockItems = [
        {
          id: 'item-1',
          name: 'Lost Item',
          category: 'Electronics',
          images: ['photo.jpg'],
          state: 'UNKNOWN',
          value: '100',
          createdAt: new Date(),
          currentBuildingId: null,
          currentLocationId: null,
        },
      ];

      mockDb.offset.mockResolvedValue(mockItems);

      const result = await service.getItemsWithUnknownLocation('user-1');

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('item-1');
      expect(result[0].state).toBe('UNKNOWN');
    });

    it('respects limit and offset options', async () => {
      mockDb.offset.mockResolvedValue([]);

      await service.getItemsWithUnknownLocation('user-1', { limit: 25, offset: 10 });

      expect(mockDb.limit).toHaveBeenCalledWith(25);
      expect(mockDb.offset).toHaveBeenCalledWith(10);
    });

    it('uses default limit of 50', async () => {
      mockDb.offset.mockResolvedValue([]);

      await service.getItemsWithUnknownLocation('user-1');

      expect(mockDb.limit).toHaveBeenCalledWith(50);
    });

    it('formats value as string', async () => {
      const mockItems = [
        {
          id: 'item-1',
          name: 'Expensive Item',
          category: null,
          images: null,
          state: 'ACTIVE',
          value: '250.50',
          createdAt: new Date(),
          currentBuildingId: null,
          currentLocationId: null,
        },
      ];

      mockDb.offset.mockResolvedValue(mockItems);

      const result = await service.getItemsWithUnknownLocation('user-1');

      expect(result[0].value).toBe('250.50');
    });
  });

  describe('getUnknownLocationCount', () => {
    it('returns count of items needing reconciliation', async () => {
      const mockItems = [{ id: 'item-1' }, { id: 'item-2' }, { id: 'item-3' }];

      mockDb.offset.mockResolvedValue(mockItems);

      // Re-mock for count query
      mockDb.select.mockReturnThis();
      mockDb.from.mockReturnThis();
      mockDb.where.mockResolvedValue(mockItems);

      const count = await service.getUnknownLocationCount('user-1');

      expect(count).toBe(3);
    });
  });

  describe('getProgress', () => {
    it('returns progress stats', async () => {
      mockDb.where.mockResolvedValue([{ id: '1' }, { id: '2' }]);

      const progress = await service.getProgress('user-1');

      expect(progress).toHaveProperty('totalUnknown');
      expect(progress).toHaveProperty('reconciled');
      expect(progress).toHaveProperty('remaining');
      expect(progress.reconciled).toBe(0); // Session starts at 0
    });
  });

  describe('assignLocation', () => {
    it('updates item location and returns success', async () => {
      const mockItem = {
        id: 'item-1',
        name: 'Test Item',
        state: 'UNKNOWN',
        currentBuildingId: null,
        currentLocationId: null,
      };

      const mockLocation = {
        id: 'loc-1',
        name: 'Kitchen',
        building: { userId: 'user-1' },
      };

      mockDb.query.items.findFirst.mockResolvedValue(mockItem);
      mockDb.query.locations.findFirst.mockResolvedValue(mockLocation);
      mockDb.returning.mockResolvedValue([{ ...mockItem, currentLocationId: 'loc-1' }]);

      const result = await service.assignLocation({
        itemId: 'item-1',
        userId: 'user-1',
        buildingId: 'building-1',
        locationId: 'loc-1',
        actorId: 'user-1',
      });

      expect(result.success).toBe(true);
      expect(result.newLocationId).toBe('loc-1');
    });

    it('returns error if item not found', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(null);

      const result = await service.assignLocation({
        itemId: 'nonexistent',
        userId: 'user-1',
        buildingId: 'building-1',
        locationId: 'loc-1',
        actorId: 'user-1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Item not found');
    });

    it('returns error if location not owned by user', async () => {
      const mockItem = { id: 'item-1', state: 'UNKNOWN' };
      const mockLocation = {
        id: 'loc-1',
        building: { userId: 'other-user' }, // Different user
      };

      mockDb.query.items.findFirst.mockResolvedValue(mockItem);
      mockDb.query.locations.findFirst.mockResolvedValue(mockLocation);

      const result = await service.assignLocation({
        itemId: 'item-1',
        userId: 'user-1',
        buildingId: 'building-1',
        locationId: 'loc-1',
        actorId: 'user-1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Location not found or not owned by user');
    });

    it('changes item state from UNKNOWN to ACTIVE', async () => {
      const mockItem = {
        id: 'item-1',
        state: 'UNKNOWN',
        currentBuildingId: null,
        currentLocationId: null,
      };

      const mockLocation = {
        id: 'loc-1',
        building: { userId: 'user-1' },
      };

      mockDb.query.items.findFirst.mockResolvedValue(mockItem);
      mockDb.query.locations.findFirst.mockResolvedValue(mockLocation);
      mockDb.returning.mockResolvedValue([{ ...mockItem, state: 'ACTIVE' }]);

      await service.assignLocation({
        itemId: 'item-1',
        userId: 'user-1',
        buildingId: 'building-1',
        locationId: 'loc-1',
        actorId: 'user-1',
      });

      // Check that state was updated to ACTIVE
      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          state: 'ACTIVE',
        })
      );
    });
  });

  describe('bulkAssignLocation', () => {
    it('assigns location to multiple items', async () => {
      const mockItems = [
        { id: 'item-1', state: 'UNKNOWN', currentBuildingId: null, currentLocationId: null },
        { id: 'item-2', state: 'ACTIVE', currentBuildingId: null, currentLocationId: null },
      ];

      const mockLocation = {
        id: 'loc-1',
        building: { userId: 'user-1' },
      };

      mockDb.query.items.findMany.mockResolvedValue(mockItems);
      mockDb.query.locations.findFirst.mockResolvedValue(mockLocation);
      mockDb.returning.mockResolvedValue(mockItems);

      const result = await service.bulkAssignLocation({
        itemIds: ['item-1', 'item-2'],
        userId: 'user-1',
        buildingId: 'building-1',
        locationId: 'loc-1',
        actorId: 'user-1',
      });

      expect(result.success).toBe(2);
      expect(result.failed).toBe(0);
      expect(result.results).toHaveLength(2);
    });

    it('returns empty result for empty itemIds', async () => {
      const result = await service.bulkAssignLocation({
        itemIds: [],
        userId: 'user-1',
        buildingId: 'building-1',
        locationId: 'loc-1',
        actorId: 'user-1',
      });

      expect(result.success).toBe(0);
      expect(result.failed).toBe(0);
      expect(result.results).toHaveLength(0);
    });

    it('returns error if not all items found', async () => {
      mockDb.query.items.findMany.mockResolvedValue([{ id: 'item-1' }]); // Only 1 found

      const result = await service.bulkAssignLocation({
        itemIds: ['item-1', 'item-2'],
        userId: 'user-1',
        buildingId: 'building-1',
        locationId: 'loc-1',
        actorId: 'user-1',
      });

      expect(result.success).toBe(0);
      expect(result.failed).toBe(2);
      expect(result.results[0].error).toContain('not found');
    });

    it('returns error if location not owned', async () => {
      const mockItems = [{ id: 'item-1' }];
      const mockLocation = {
        id: 'loc-1',
        building: { userId: 'other-user' },
      };

      mockDb.query.items.findMany.mockResolvedValue(mockItems);
      mockDb.query.locations.findFirst.mockResolvedValue(mockLocation);

      const result = await service.bulkAssignLocation({
        itemIds: ['item-1'],
        userId: 'user-1',
        buildingId: 'building-1',
        locationId: 'loc-1',
        actorId: 'user-1',
      });

      expect(result.success).toBe(0);
      expect(result.failed).toBe(1);
      expect(result.results[0].error).toContain('not owned');
    });
  });

  describe('skipItem', () => {
    it('returns success for valid item', async () => {
      const mockItem = { id: 'item-1', state: 'ACTIVE' };

      mockDb.query.items.findFirst.mockResolvedValue(mockItem);
      mockDb.returning.mockResolvedValue([{ ...mockItem, state: 'UNKNOWN' }]);

      const result = await service.skipItem({
        itemId: 'item-1',
        userId: 'user-1',
        actorId: 'user-1',
      });

      expect(result.success).toBe(true);
    });

    it('returns error if item not found', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(null);

      const result = await service.skipItem({
        itemId: 'nonexistent',
        userId: 'user-1',
        actorId: 'user-1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Item not found');
    });

    it('sets state to UNKNOWN if not already', async () => {
      const mockItem = { id: 'item-1', state: 'ACTIVE' };

      mockDb.query.items.findFirst.mockResolvedValue(mockItem);
      mockDb.returning.mockResolvedValue([{ ...mockItem, state: 'UNKNOWN' }]);

      await service.skipItem({
        itemId: 'item-1',
        userId: 'user-1',
        actorId: 'user-1',
      });

      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          state: 'UNKNOWN',
          needsReview: true,
        })
      );
    });

    it('does not update if already UNKNOWN', async () => {
      const mockItem = { id: 'item-1', state: 'UNKNOWN' };

      mockDb.query.items.findFirst.mockResolvedValue(mockItem);

      await service.skipItem({
        itemId: 'item-1',
        userId: 'user-1',
        actorId: 'user-1',
      });

      // Should not call update since already UNKNOWN
      expect(mockDb.update).not.toHaveBeenCalled();
    });
  });

  describe('integration scenarios', () => {
    it('full reconciliation workflow: query, assign, verify progress', async () => {
      // 1. Query unknown items
      const unknownItems = [
        {
          id: 'item-1',
          name: 'Lost Camera',
          category: 'Electronics',
          images: null,
          state: 'UNKNOWN',
          value: null,
          createdAt: new Date(),
          currentBuildingId: null,
          currentLocationId: null,
        },
      ];

      mockDb.offset.mockResolvedValue(unknownItems);

      const items = await service.getItemsWithUnknownLocation('user-1');
      expect(items).toHaveLength(1);

      // 2. Get count
      mockDb.where.mockResolvedValue([{ id: 'item-1' }]);
      const count = await service.getUnknownLocationCount('user-1');
      expect(count).toBe(1);

      // 3. Assign location
      const mockLocation = {
        id: 'loc-1',
        building: { userId: 'user-1' },
      };

      mockDb.query.items.findFirst.mockResolvedValue(unknownItems[0]);
      mockDb.query.locations.findFirst.mockResolvedValue(mockLocation);
      mockDb.returning.mockResolvedValue([
        { ...unknownItems[0], currentLocationId: 'loc-1', state: 'ACTIVE' },
      ]);

      const result = await service.assignLocation({
        itemId: 'item-1',
        userId: 'user-1',
        buildingId: 'building-1',
        locationId: 'loc-1',
        actorId: 'user-1',
      });

      expect(result.success).toBe(true);
    });
  });
});
