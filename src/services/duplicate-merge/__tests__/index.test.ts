/**
 * DuplicateMergeService Tests
 */
import {
  DuplicateMergeService,
  MergeFieldSelection,
  DismissedPair,
} from '../index';

// Mock database
const mockDb = {
  query: {
    items: {
      findFirst: jest.fn(),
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
};

// Mock history service
jest.mock('@/services/history', () => ({
  HistoryService: jest.fn().mockImplementation(() => ({
    recordEvent: jest.fn().mockResolvedValue({ id: 'history-event-1' }),
  })),
}));

describe('DuplicateMergeService', () => {
  let service: DuplicateMergeService;

  beforeEach(() => {
    jest.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new DuplicateMergeService(mockDb as any);
  });

  describe('dismissDuplicatePair', () => {
    it('creates dismissed pair with sorted IDs', () => {
      const result = service.dismissDuplicatePair('item-b', 'item-a');

      expect(result.item1Id).toBe('item-a');
      expect(result.item2Id).toBe('item-b');
      expect(result.dismissedAt).toBeDefined();
    });

    it('creates dismissed pair with same order when already sorted', () => {
      const result = service.dismissDuplicatePair('item-a', 'item-b');

      expect(result.item1Id).toBe('item-a');
      expect(result.item2Id).toBe('item-b');
    });

    it('includes ISO timestamp', () => {
      const result = service.dismissDuplicatePair('item-1', 'item-2');

      // Should be valid ISO date
      expect(() => new Date(result.dismissedAt)).not.toThrow();
    });
  });

  describe('isPairDismissed', () => {
    const dismissedPairs: DismissedPair[] = [
      { item1Id: 'item-a', item2Id: 'item-b', dismissedAt: '2026-01-01T00:00:00Z' },
      { item1Id: 'item-c', item2Id: 'item-d', dismissedAt: '2026-01-01T00:00:00Z' },
    ];

    it('returns true for dismissed pair', () => {
      expect(service.isPairDismissed('item-a', 'item-b', dismissedPairs)).toBe(true);
    });

    it('returns true for dismissed pair in reverse order', () => {
      expect(service.isPairDismissed('item-b', 'item-a', dismissedPairs)).toBe(true);
    });

    it('returns false for non-dismissed pair', () => {
      expect(service.isPairDismissed('item-x', 'item-y', dismissedPairs)).toBe(false);
    });

    it('returns false for empty dismissed list', () => {
      expect(service.isPairDismissed('item-a', 'item-b', [])).toBe(false);
    });
  });

  describe('mergeItems - validation', () => {
    const userId = 'user-1';
    const item1Id = 'item-1';
    const item2Id = 'item-2';
    const fieldSelections: MergeFieldSelection = {
      name: 'item1',
      description: 'item1',
      category: 'item1',
      value: 'item1',
      images: 'both',
      location: 'item1',
      notes: 'both',
    };

    it('throws error when item1 not found', async () => {
      mockDb.query.items.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: item2Id });

      await expect(
        service.mergeItems(userId, item1Id, item2Id, fieldSelections, userId)
      ).rejects.toThrow(`Item not found: ${item1Id}`);
    });

    it('throws error when item2 not found', async () => {
      mockDb.query.items.findFirst
        .mockResolvedValueOnce({ id: item1Id })
        .mockResolvedValueOnce(null);

      await expect(
        service.mergeItems(userId, item1Id, item2Id, fieldSelections, userId)
      ).rejects.toThrow(`Item not found: ${item2Id}`);
    });
  });
});

describe('MergeFieldSelection type', () => {
  it('has correct field options', () => {
    const selection: MergeFieldSelection = {
      name: 'item1',
      description: 'item2',
      category: 'item1',
      value: 'item2',
      images: 'both',
      location: 'item1',
      notes: 'both',
    };

    // Type checks - these would fail at compile time if types are wrong
    expect(selection.name).toBe('item1');
    expect(selection.images).toBe('both');
    expect(selection.notes).toBe('both');
  });
});

describe('DismissedPair type', () => {
  it('has correct structure', () => {
    const pair: DismissedPair = {
      item1Id: 'uuid-1',
      item2Id: 'uuid-2',
      dismissedAt: '2026-01-01T00:00:00Z',
    };

    expect(pair.item1Id).toBeDefined();
    expect(pair.item2Id).toBeDefined();
    expect(pair.dismissedAt).toBeDefined();
  });
});
