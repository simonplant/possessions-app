/**
 * BulkEditService Tests
 */
import { BulkEditService, BulkUpdateChanges } from '@/services/bulk-edit';

// Mock history service
jest.mock('@/services/history', () => ({
  HistoryService: jest.fn().mockImplementation(() => ({
    recordEvent: jest.fn().mockResolvedValue({ id: 'history-event-1' }),
  })),
}));

// Mock undo service
jest.mock('@/services/undo', () => ({
  UndoService: jest.fn().mockImplementation(() => ({
    logOperation: jest.fn().mockResolvedValue({ id: 'undo-op-1' }),
  })),
}));

// Mock error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
  logWarning: jest.fn(),
}));

interface SelectChain {
  from: jest.Mock<SelectChain>;
  where: jest.Mock<SelectChain & Promise<unknown[]>>;
  limit: jest.Mock<Promise<unknown[]>>;
}

interface UpdateChain {
  set: jest.Mock<UpdateChain>;
  where: jest.Mock<Promise<undefined>>;
}

/**
 * Helper to create a chainable mock database that properly supports
 * chained method calls like select().from().where().limit()
 */
function createMockDb(options: {
  locationResult?: unknown[];
  itemsResult?: unknown[];
} = {}) {
  const { locationResult = [], itemsResult = [] } = options;

  // Track call count to return different results for location vs items queries
  let selectCallCount = 0;

  const createSelectChain = (result: unknown[]): SelectChain => {
    const chain: SelectChain = {
      from: jest.fn(() => chain),
      where: jest.fn(() => chain) as jest.Mock<SelectChain & Promise<unknown[]>>,
      limit: jest.fn(() => Promise.resolve(result)),
    };
    // Make where() also resolve for non-limit queries (items query)
    chain.where.mockImplementation(() => {
      // Return the chain but also make it thenable for direct await
      const thenable = Object.assign(Promise.resolve(result), chain);
      return thenable;
    });
    return chain;
  };

  const updateChain: UpdateChain = {
    set: jest.fn((): UpdateChain => updateChain),
    where: jest.fn(() => Promise.resolve(undefined)),
  };

  return {
    select: jest.fn(() => {
      selectCallCount++;
      // First select is for location check (if location update), second is for items
      if (selectCallCount === 1 && locationResult.length > 0) {
        return createSelectChain(locationResult);
      }
      return createSelectChain(itemsResult);
    }),
    update: jest.fn(() => updateChain),
  };
}

describe('BulkEditService', () => {
  const userId = 'user-123';
  const actorId = 'user-123';

  describe('bulkUpdate', () => {
    describe('input validation', () => {
      it('returns empty result for empty itemIds array', async () => {
        const mockDb = createMockDb();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const service = new BulkEditService(mockDb as any);

        const result = await service.bulkUpdate([], { category: 'Electronics' }, userId);

        expect(result.successCount).toBe(0);
        expect(result.failureCount).toBe(0);
        expect(result.results).toHaveLength(0);
      });

      it('returns failures when no changes specified', async () => {
        const mockDb = createMockDb();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const service = new BulkEditService(mockDb as any);
        const itemIds = ['item-1', 'item-2'];

        const result = await service.bulkUpdate(itemIds, {}, userId);

        expect(result.successCount).toBe(0);
        expect(result.failureCount).toBe(2);
        expect(result.results).toHaveLength(2);
        expect(result.results[0].error).toBe('No changes specified');
      });

      it('validates location exists when changing location', async () => {
        // Location query returns empty (not found)
        const mockDb = createMockDb({ locationResult: [] });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const service = new BulkEditService(mockDb as any);

        const result = await service.bulkUpdate(
          ['item-1'],
          { currentLocationId: 'invalid-location' },
          userId
        );

        expect(result.successCount).toBe(0);
        expect(result.failureCount).toBe(1);
        expect(result.results[0].error).toBe('Invalid location ID');
      });
    });

    describe('ownership validation', () => {
      it('fails for items not found', async () => {
        const mockDb = createMockDb({
          locationResult: [{ buildingId: 'building-1' }],
          itemsResult: [], // Items not found
        });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const service = new BulkEditService(mockDb as any);

        const result = await service.bulkUpdate(
          ['item-1', 'item-2'],
          { currentLocationId: 'location-1' },
          userId
        );

        expect(result.failureCount).toBe(2);
        expect(result.results[0].error).toBe('Item not found');
        expect(result.results[1].error).toBe('Item not found');
      });

      it('fails for items not owned by user', async () => {
        const mockDb = createMockDb({
          locationResult: [{ buildingId: 'building-1' }],
          itemsResult: [
            {
              id: 'item-1',
              userId: 'different-user',
              category: 'Books',
              currentLocationId: null,
              currentBuildingId: null,
              aiExtractedData: null,
            },
          ],
        });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const service = new BulkEditService(mockDb as any);

        const result = await service.bulkUpdate(
          ['item-1'],
          { currentLocationId: 'location-1' },
          userId
        );

        expect(result.failureCount).toBe(1);
        expect(result.results[0].error).toBe('Item not owned by user');
      });
    });

    describe('successful updates', () => {
      const mockItem = {
        id: 'item-1',
        userId: 'user-123',
        category: 'Books',
        currentLocationId: 'old-location',
        currentBuildingId: 'old-building',
        aiExtractedData: { tags: ['old-tag'] },
      };

      it('successfully updates category', async () => {
        const mockDb = createMockDb({ itemsResult: [mockItem] });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const service = new BulkEditService(mockDb as any);

        const result = await service.bulkUpdate(['item-1'], { category: 'Electronics' }, userId);

        expect(result.successCount).toBe(1);
        expect(result.failureCount).toBe(0);
        expect(result.undoOperationId).toBe('undo-op-1');
      });

      it('successfully updates location', async () => {
        const mockDb = createMockDb({
          locationResult: [{ buildingId: 'new-building' }],
          itemsResult: [mockItem],
        });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const service = new BulkEditService(mockDb as any);

        const result = await service.bulkUpdate(
          ['item-1'],
          { currentLocationId: 'new-location' },
          userId
        );

        expect(result.successCount).toBe(1);
        expect(result.failureCount).toBe(0);
        expect(result.undoOperationId).toBe('undo-op-1');
      });

      it('successfully updates tags', async () => {
        const mockDb = createMockDb({ itemsResult: [mockItem] });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const service = new BulkEditService(mockDb as any);

        const result = await service.bulkUpdate(
          ['item-1'],
          { tags: ['new-tag-1', 'new-tag-2'] },
          userId
        );

        expect(result.successCount).toBe(1);
        expect(result.failureCount).toBe(0);
      });

      it('returns undo operation ID', async () => {
        const mockDb = createMockDb({
          locationResult: [{ buildingId: 'new-building' }],
          itemsResult: [mockItem],
        });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const service = new BulkEditService(mockDb as any);

        const result = await service.bulkUpdate(
          ['item-1'],
          { currentLocationId: 'new-location' },
          userId,
          actorId
        );

        expect(result.undoOperationId).toBeDefined();
        expect(result.undoOperationId).toBe('undo-op-1');
      });
    });

    describe('mixed success and failure', () => {
      it('handles partial failures correctly', async () => {
        const foundItem = {
          id: 'item-1',
          userId: 'user-123',
          category: 'Books',
          currentLocationId: null,
          currentBuildingId: null,
          aiExtractedData: null,
        };
        const wrongOwnerItem = {
          id: 'item-2',
          userId: 'other-user',
          category: 'Books',
          currentLocationId: null,
          currentBuildingId: null,
          aiExtractedData: null,
        };

        // Items query - item-3 not found, item-2 wrong owner
        const mockDb = createMockDb({ itemsResult: [foundItem, wrongOwnerItem] });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const service = new BulkEditService(mockDb as any);

        const result = await service.bulkUpdate(
          ['item-1', 'item-2', 'item-3'],
          { category: 'Electronics' },
          userId
        );

        expect(result.successCount).toBe(1);
        expect(result.failureCount).toBe(2);
        expect(result.results).toHaveLength(3);

        // Check individual results
        const item1Result = result.results.find((r) => r.itemId === 'item-1');
        const item2Result = result.results.find((r) => r.itemId === 'item-2');
        const item3Result = result.results.find((r) => r.itemId === 'item-3');

        expect(item1Result?.success).toBe(true);
        expect(item2Result?.success).toBe(false);
        expect(item2Result?.error).toBe('Item not owned by user');
        expect(item3Result?.success).toBe(false);
        expect(item3Result?.error).toBe('Item not found');
      });
    });
  });

  describe('BulkUpdateChanges type', () => {
    it('accepts valid change combinations', () => {
      const categoryOnly: BulkUpdateChanges = { category: 'Electronics' };
      const locationOnly: BulkUpdateChanges = { currentLocationId: 'loc-1' };
      const tagsOnly: BulkUpdateChanges = { tags: ['tag1', 'tag2'] };
      const allChanges: BulkUpdateChanges = {
        category: 'Electronics',
        currentLocationId: 'loc-1',
        tags: ['tag1'],
      };

      // Type checks - these would fail at compile time if types are wrong
      expect(categoryOnly.category).toBe('Electronics');
      expect(locationOnly.currentLocationId).toBe('loc-1');
      expect(tagsOnly.tags).toEqual(['tag1', 'tag2']);
      expect(allChanges.category).toBeDefined();
      expect(allChanges.currentLocationId).toBeDefined();
      expect(allChanges.tags).toBeDefined();
    });
  });
});

describe('BulkEditService performance', () => {
  it('should complete bulk updates efficiently', async () => {
    // This is a placeholder for performance testing
    // Actual performance test would require integration testing
    expect(true).toBe(true);
  });
});
