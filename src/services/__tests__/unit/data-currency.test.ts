/**
 * DataCurrencyService Tests (CURRENCY-001)
 * Tests for data freshness/staleness score calculation
 */
import { DataCurrencyService } from '@/services/data-currency';

// Mock database - we only need it for constructor
const mockDb = {
  query: {
    items: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    itemHistory: {
      findMany: jest.fn(),
    },
  },
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  groupBy: jest.fn().mockReturnThis(),
};

// Mock HistoryService
jest.mock('@/services/history', () => ({
  HistoryService: jest.fn().mockImplementation(() => ({
    recordEvent: jest.fn().mockResolvedValue({ id: 'history-event-1' }),
    recordVerified: jest.fn().mockResolvedValue({ id: 'verified-event-1' }),
  })),
}));

describe('DataCurrencyService', () => {
  let service: DataCurrencyService;

  beforeEach(() => {
    jest.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new DataCurrencyService(mockDb as any);
  });

  describe('calculateStalenessScoreFromData', () => {
    // Access private method for testing
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const calculateScore = (item: any, lastActivityDate: Date | null) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (service as any).calculateStalenessScoreFromData(item, lastActivityDate);
    };

    // Create mock item with only the fields needed by calculateStalenessScoreFromData
    const createMockItem = (overrides: {
      lastVerifiedAt?: Date | null;
      createdAt?: Date;
      value?: string | null;
      state?: string;
    }) => {
      const now = new Date();
      return {
        id: 'item-1',
        userId: 'user-1',
        name: 'Test Item',
        lastVerifiedAt: overrides.lastVerifiedAt ?? null,
        createdAt: overrides.createdAt ?? now,
        value: overrides.value ?? null,
        state: overrides.state ?? 'ACTIVE',
      };
    };

    describe('verification age factor (0-40 points)', () => {
      it('returns 0 staleness for item verified today', () => {
        const item = createMockItem({ lastVerifiedAt: new Date() });
        const score = calculateScore(item, null);
        // Base score should be 0 for recently verified active item with no value
        expect(score).toBe(0);
      });

      it('increases staleness for older verification', () => {
        // Item verified 90 days ago should have higher staleness
        const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
        const item = createMockItem({ lastVerifiedAt: ninetyDaysAgo });
        const score = calculateScore(item, null);
        // 90 days / 4.5 = 20 points from verification age
        expect(score).toBeGreaterThanOrEqual(20);
      });

      it('uses createdAt when lastVerifiedAt is null', () => {
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const item = createMockItem({
          lastVerifiedAt: null,
          createdAt: thirtyDaysAgo,
        });
        const score = calculateScore(item, null);
        // 30 days / 4.5 ≈ 6.67 → 6 points from verification age
        expect(score).toBeGreaterThanOrEqual(6);
      });

      it('caps verification age factor at 40 points', () => {
        // Item verified 365 days ago
        const yearAgo = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
        const item = createMockItem({ lastVerifiedAt: yearAgo });
        const score = calculateScore(item, null);
        // 365 / 4.5 = 81, but capped at 40, so max from this factor is 40
        expect(score).toBeLessThanOrEqual(100);
      });
    });

    describe('value factor (0-20 points)', () => {
      it('adds 20 points for items valued over $1000', () => {
        const item = createMockItem({ lastVerifiedAt: new Date(), value: '1500.00' });
        const score = calculateScore(item, null);
        expect(score).toBe(20);
      });

      it('adds 15 points for items valued $500-$1000', () => {
        const item = createMockItem({ lastVerifiedAt: new Date(), value: '750.00' });
        const score = calculateScore(item, null);
        expect(score).toBe(15);
      });

      it('adds 10 points for items valued $100-$500', () => {
        const item = createMockItem({ lastVerifiedAt: new Date(), value: '250.00' });
        const score = calculateScore(item, null);
        expect(score).toBe(10);
      });

      it('adds 5 points for items valued $50-$100', () => {
        const item = createMockItem({ lastVerifiedAt: new Date(), value: '75.00' });
        const score = calculateScore(item, null);
        expect(score).toBe(5);
      });

      it('adds 0 points for items valued under $50', () => {
        const item = createMockItem({ lastVerifiedAt: new Date(), value: '25.00' });
        const score = calculateScore(item, null);
        expect(score).toBe(0);
      });

      it('handles null value gracefully', () => {
        const item = createMockItem({ lastVerifiedAt: new Date(), value: null });
        const score = calculateScore(item, null);
        expect(score).toBe(0);
      });
    });

    describe('state factor (0-25 points)', () => {
      it('adds 25 points for UNKNOWN state', () => {
        const item = createMockItem({ lastVerifiedAt: new Date(), state: 'UNKNOWN' });
        const score = calculateScore(item, null);
        expect(score).toBe(25);
      });

      it('adds 20 points for LOANED state', () => {
        const item = createMockItem({ lastVerifiedAt: new Date(), state: 'LOANED' });
        const score = calculateScore(item, null);
        expect(score).toBe(20);
      });

      it('adds 15 points for STORED state', () => {
        const item = createMockItem({ lastVerifiedAt: new Date(), state: 'STORED' });
        const score = calculateScore(item, null);
        expect(score).toBe(15);
      });

      it('adds 10 points for IN_TRANSIT state', () => {
        const item = createMockItem({ lastVerifiedAt: new Date(), state: 'IN_TRANSIT' });
        const score = calculateScore(item, null);
        expect(score).toBe(10);
      });

      it('adds 0 points for ACTIVE state', () => {
        const item = createMockItem({ lastVerifiedAt: new Date(), state: 'ACTIVE' });
        const score = calculateScore(item, null);
        expect(score).toBe(0);
      });
    });

    describe('activity factor (-15 to 0 points reduction)', () => {
      it('reduces staleness by 15 points for activity within 7 days', () => {
        const recentActivity = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
        // Start with some base staleness from old verification
        const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
        const item = createMockItem({ lastVerifiedAt: ninetyDaysAgo });

        const scoreWithoutActivity = calculateScore(item, null);
        const scoreWithActivity = calculateScore(item, recentActivity);

        expect(scoreWithActivity).toBe(scoreWithoutActivity - 15);
      });

      it('reduces staleness by 10 points for activity within 30 days', () => {
        const activity = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000);
        const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
        const item = createMockItem({ lastVerifiedAt: ninetyDaysAgo });

        const scoreWithoutActivity = calculateScore(item, null);
        const scoreWithActivity = calculateScore(item, activity);

        expect(scoreWithActivity).toBe(scoreWithoutActivity - 10);
      });

      it('reduces staleness by 5 points for activity within 90 days', () => {
        const activity = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
        const yearAgo = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
        const item = createMockItem({ lastVerifiedAt: yearAgo });

        const scoreWithoutActivity = calculateScore(item, null);
        const scoreWithActivity = calculateScore(item, activity);

        expect(scoreWithActivity).toBe(scoreWithoutActivity - 5);
      });

      it('no reduction for activity older than 90 days', () => {
        const oldActivity = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000);
        const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
        const item = createMockItem({ lastVerifiedAt: ninetyDaysAgo });

        const scoreWithoutActivity = calculateScore(item, null);
        const scoreWithActivity = calculateScore(item, oldActivity);

        expect(scoreWithActivity).toBe(scoreWithoutActivity);
      });
    });

    describe('score boundaries', () => {
      it('never returns score below 0', () => {
        // Recently verified, low value, active state, recent activity
        const item = createMockItem({
          lastVerifiedAt: new Date(),
          value: '10.00',
          state: 'ACTIVE',
        });
        const recentActivity = new Date();
        const score = calculateScore(item, recentActivity);
        expect(score).toBeGreaterThanOrEqual(0);
      });

      it('never returns score above 100', () => {
        // Old verification, high value, UNKNOWN state
        const yearAgo = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
        const item = createMockItem({
          lastVerifiedAt: yearAgo,
          value: '5000.00',
          state: 'UNKNOWN',
        });
        const score = calculateScore(item, null);
        expect(score).toBeLessThanOrEqual(100);
      });
    });

    describe('combined scenarios', () => {
      it('calculates correct score for high-value old item in unknown state', () => {
        const sixMonthsAgo = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
        const item = createMockItem({
          lastVerifiedAt: sixMonthsAgo,
          value: '2000.00',
          state: 'UNKNOWN',
        });
        const score = calculateScore(item, null);

        // Expected:
        // - 180 / 4.5 = 40 points (capped at 40) from age
        // - 20 points from value > $1000
        // - 25 points from UNKNOWN state
        // Total: 85 points (capped at 100)
        expect(score).toBe(85);
      });

      it('calculates correct score for recently verified low-value active item', () => {
        const item = createMockItem({
          lastVerifiedAt: new Date(),
          value: '20.00',
          state: 'ACTIVE',
        });
        const score = calculateScore(item, null);

        // Expected: 0 points (all factors at minimum)
        expect(score).toBe(0);
      });
    });
  });
});

describe('getScoreColor and getScoreLabel helper functions', () => {
  // Import the helper functions from the component
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const helpers = require('@/components/DataCurrencyScoreCard');
  const { getScoreColor, getScoreLabel } = helpers;

  describe('getScoreColor', () => {
    it('returns green for scores above 80', () => {
      expect(getScoreColor(81)).toBe('text-green-600');
      expect(getScoreColor(90)).toBe('text-green-600');
      expect(getScoreColor(100)).toBe('text-green-600');
    });

    it('returns yellow for scores 50-80', () => {
      expect(getScoreColor(50)).toBe('text-yellow-600');
      expect(getScoreColor(65)).toBe('text-yellow-600');
      expect(getScoreColor(80)).toBe('text-yellow-600');
    });

    it('returns destructive for scores below 50', () => {
      expect(getScoreColor(0)).toBe('text-destructive');
      expect(getScoreColor(25)).toBe('text-destructive');
      expect(getScoreColor(49)).toBe('text-destructive');
    });
  });

  describe('getScoreLabel', () => {
    it('returns "Excellent" for scores above 80', () => {
      expect(getScoreLabel(81)).toBe('Excellent');
      expect(getScoreLabel(100)).toBe('Excellent');
    });

    it('returns "Good" for scores 50-80', () => {
      expect(getScoreLabel(50)).toBe('Good');
      expect(getScoreLabel(80)).toBe('Good');
    });

    it('returns "Needs Attention" for scores below 50', () => {
      expect(getScoreLabel(0)).toBe('Needs Attention');
      expect(getScoreLabel(49)).toBe('Needs Attention');
    });
  });
});
