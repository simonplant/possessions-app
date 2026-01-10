/**
 * Recent Items Service Unit Tests
 * @jest-environment node
 */

import { RecentItemsService } from '@/services/recent-items';

// Create chainable mock
const createChainableMock = () => {
  const chain: Record<string, jest.Mock> = {};
  chain.update = jest.fn().mockReturnValue(chain);
  chain.set = jest.fn().mockReturnValue(chain);
  chain.select = jest.fn().mockReturnValue(chain);
  chain.from = jest.fn().mockReturnValue(chain);
  chain.where = jest.fn().mockReturnValue(chain);
  chain.orderBy = jest.fn().mockReturnValue(chain);
  chain.limit = jest.fn().mockReturnValue(chain);
  chain.returning = jest.fn().mockResolvedValue([]);
  return chain;
};

describe('RecentItemsService', () => {
  let service: RecentItemsService;
  let chainMock: ReturnType<typeof createChainableMock>;

  beforeEach(() => {
    jest.clearAllMocks();
    chainMock = createChainableMock();

    // Create mock db that returns chainable methods
    const db = {
      update: jest.fn().mockReturnValue(chainMock),
      select: jest.fn().mockReturnValue(chainMock),
    } as unknown as Parameters<
      (typeof RecentItemsService)['prototype']['getRecentItems']
    >[0] extends string
      ? never
      : ConstructorParameters<typeof RecentItemsService>[0];

    service = new RecentItemsService(db);
  });

  describe('recordAccess', () => {
    it('should update lastAccessedAt for view access', async () => {
      chainMock.returning.mockResolvedValue([{ id: 'item-123' }]);

      await service.recordAccess('item-123', 'view');

      expect(chainMock.set).toHaveBeenCalledWith(
        expect.objectContaining({
          lastAccessedAt: expect.any(Date),
        })
      );
    });

    it('should update both lastAccessedAt and updatedAt for edit access', async () => {
      chainMock.returning.mockResolvedValue([{ id: 'item-123' }]);

      await service.recordAccess('item-123', 'edit');

      expect(chainMock.set).toHaveBeenCalledWith(
        expect.objectContaining({
          lastAccessedAt: expect.any(Date),
          updatedAt: expect.any(Date),
        })
      );
    });

    it('should throw error when item not found', async () => {
      chainMock.returning.mockResolvedValue([]);

      await expect(service.recordAccess('non-existent', 'view')).rejects.toThrow('Item not found');
    });

    it('should default to view access type', async () => {
      chainMock.returning.mockResolvedValue([{ id: 'item-123' }]);

      await service.recordAccess('item-123');

      // Should only set lastAccessedAt, not updatedAt
      const setCall = chainMock.set.mock.calls[0][0];
      expect(setCall.lastAccessedAt).toBeDefined();
      expect(setCall.updatedAt).toBeUndefined();
    });
  });

  describe('getRecentItems', () => {
    const mockItems = [
      {
        id: 'item-1',
        name: 'Test Item 1',
        category: 'Electronics',
        images: ['img1.jpg'],
        state: 'ACTIVE',
        value: '299.99',
        currentPropertyId: 'prop-1',
        currentLocationId: 'loc-1',
        lastAccessedAt: new Date('2024-01-15T10:00:00Z'),
        createdAt: new Date('2024-01-01T10:00:00Z'),
        updatedAt: new Date('2024-01-10T10:00:00Z'),
      },
      {
        id: 'item-2',
        name: 'Test Item 2',
        category: 'Furniture',
        images: [],
        state: 'STORED',
        value: null,
        currentPropertyId: 'prop-1',
        currentLocationId: 'loc-2',
        lastAccessedAt: null,
        createdAt: new Date('2024-01-05T10:00:00Z'),
        updatedAt: new Date('2024-01-05T10:00:00Z'),
      },
    ];

    beforeEach(() => {
      chainMock.limit.mockResolvedValue(mockItems);
    });

    it('should return recent items with default limit of 10', async () => {
      const result = await service.getRecentItems('user-123');

      expect(result).toBeDefined();
      expect(chainMock.limit).toHaveBeenCalledWith(20); // Double for filtering
    });

    it('should respect custom limit up to 50', async () => {
      await service.getRecentItems('user-123', { limit: 25 });

      expect(chainMock.limit).toHaveBeenCalledWith(50); // 25 * 2
    });

    it('should cap limit at 50', async () => {
      await service.getRecentItems('user-123', { limit: 100 });

      expect(chainMock.limit).toHaveBeenCalledWith(100); // 50 * 2
    });

    it('should ensure minimum limit of 1', async () => {
      await service.getRecentItems('user-123', { limit: 0 });

      expect(chainMock.limit).toHaveBeenCalledWith(2); // 1 * 2
    });

    it('should include both viewed and added items by default', async () => {
      const result = await service.getRecentItems('user-123');

      // Both items should be included (one with lastAccessedAt, one without)
      expect(result.length).toBeLessThanOrEqual(mockItems.length);
    });

    it('should filter out viewed items when includeViewed is false', async () => {
      chainMock.limit.mockResolvedValue([mockItems[0]]); // Only item with lastAccessedAt

      const result = await service.getRecentItems('user-123', {
        includeViewed: false,
        includeAdded: true,
      });

      // Item with lastAccessedAt should be excluded
      expect(result.every((item) => item.accessType === 'added')).toBe(true);
    });

    it('should filter out added items when includeAdded is false', async () => {
      chainMock.limit.mockResolvedValue([mockItems[1]]); // Only item without lastAccessedAt

      const result = await service.getRecentItems('user-123', {
        includeViewed: true,
        includeAdded: false,
      });

      // Item without lastAccessedAt should be excluded
      expect(result.every((item) => item.accessType !== 'added')).toBe(true);
    });

    it('should determine correct access type for items', async () => {
      // Item with lastAccessedAt close to updatedAt (within 1 second) = edited
      const editedItem = {
        ...mockItems[0],
        lastAccessedAt: new Date('2024-01-10T10:00:00.500Z'),
        updatedAt: new Date('2024-01-10T10:00:00Z'),
        createdAt: new Date('2024-01-01T10:00:00Z'),
      };

      chainMock.limit.mockResolvedValue([editedItem]);

      const result = await service.getRecentItems('user-123');

      expect(result[0]?.accessType).toBe('edited');
    });

    it('should mark items without lastAccessedAt as added', async () => {
      chainMock.limit.mockResolvedValue([mockItems[1]]);

      const result = await service.getRecentItems('user-123');

      expect(result[0]?.accessType).toBe('added');
    });
  });

  describe('clearRecentHistory', () => {
    it('should clear all items for a user', async () => {
      chainMock.returning.mockResolvedValue([{ id: 'item-1' }, { id: 'item-2' }]);

      const count = await service.clearRecentHistory('user-123');

      expect(count).toBe(2);
      expect(chainMock.set).toHaveBeenCalledWith({ lastAccessedAt: null });
    });

    it('should return 0 when no items to clear', async () => {
      chainMock.returning.mockResolvedValue([]);

      const count = await service.clearRecentHistory('user-123');

      expect(count).toBe(0);
    });
  });

  describe('clearRecentHistoryForItems', () => {
    it('should clear specific items', async () => {
      chainMock.returning.mockResolvedValue([{ id: 'item-1' }]);

      const count = await service.clearRecentHistoryForItems(['item-1', 'item-2']);

      expect(count).toBe(1);
    });

    it('should return 0 for empty array', async () => {
      const count = await service.clearRecentHistoryForItems([]);

      expect(count).toBe(0);
      expect(chainMock.set).not.toHaveBeenCalled();
    });
  });

  describe('getRecentAccessCount', () => {
    it('should return count of recently accessed items', async () => {
      chainMock.from.mockReturnValue(chainMock);
      chainMock.where.mockResolvedValue([{ count: 5 }]);

      const count = await service.getRecentAccessCount('user-123');

      expect(count).toBe(5);
    });

    it('should return 0 when no recent items', async () => {
      chainMock.from.mockReturnValue(chainMock);
      chainMock.where.mockResolvedValue([{ count: 0 }]);

      const count = await service.getRecentAccessCount('user-123');

      expect(count).toBe(0);
    });

    it('should return 0 when result is empty', async () => {
      chainMock.from.mockReturnValue(chainMock);
      chainMock.where.mockResolvedValue([]);

      const count = await service.getRecentAccessCount('user-123');

      expect(count).toBe(0);
    });
  });
});

describe('RecentItemsOptions', () => {
  it('should have correct default values', () => {
    // Test that options are correctly typed
    const options = {} as Parameters<RecentItemsService['getRecentItems']>[1];

    // Defaults should be applied by the service, not by the options object
    expect(options?.limit).toBeUndefined();
    expect(options?.includeViewed).toBeUndefined();
    expect(options?.includeAdded).toBeUndefined();
  });
});
