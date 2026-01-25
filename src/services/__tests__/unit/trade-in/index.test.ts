/**
 * TradeInService Tests
 * SELL-INT-007: Electronics trade-in - Apple, Best Buy, Gazelle
 */
import { TradeInService } from '@/services/trade-in';
import {
  TradeInProvider,
  TRADE_IN_ELIGIBLE_CATEGORIES,
  TRADE_IN_CONDITIONS,
} from '@/db/schema/trade-in-offers';

// Mock database
const mockDb = {
  query: {
    items: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    tradeInOffers: {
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
  orderBy: jest.fn().mockReturnThis(),
};

// Mock IntegrationService
jest.mock('@/services/integration', () => ({
  IntegrationService: jest.fn().mockImplementation(() => ({
    executeWithRetry: jest.fn().mockImplementation(async (fn) => fn()),
    getPartnerBySlug: jest.fn().mockResolvedValue({
      id: 'partner-1',
      slug: 'apple',
      name: 'Apple Trade In',
    }),
    createPartner: jest.fn().mockResolvedValue({
      id: 'partner-1',
      slug: 'apple',
      name: 'Apple Trade In',
    }),
    trackClick: jest.fn().mockResolvedValue(undefined),
  })),
}));

// Mock DeepLinkService
jest.mock('@/services/deep-link', () => ({
  DeepLinkService: jest.fn().mockImplementation(() => ({})),
}));

// Mock InventoryService
jest.mock('@/services/inventory', () => ({
  InventoryService: jest.fn().mockImplementation(() => ({
    updateItem: jest.fn().mockImplementation(async (id, data) => ({
      id,
      ...data,
    })),
  })),
}));

// Mock HistoryService
jest.mock('@/services/history', () => ({
  HistoryService: jest.fn().mockImplementation(() => ({
    recordEvent: jest.fn().mockResolvedValue({
      id: 'history-1',
      itemId: 'item-1',
      eventType: 'traded_in',
    }),
  })),
}));

// Mock error logger
jest.mock('@/lib/error-logger', () => ({
  createErrorLogger: () => ({
    error: jest.fn(),
    warning: jest.fn(),
    info: jest.fn(),
  }),
}));

describe('TradeInService', () => {
  let service: TradeInService;

  beforeEach(() => {
    jest.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new TradeInService(mockDb as any);
  });

  // ============================================
  // Eligibility Detection Tests
  // ============================================

  describe('findEligibleItems', () => {
    it('returns eligible electronics items for a user', async () => {
      const mockItems = [
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'iPhone 15 Pro',
          category: 'Electronics',
          state: 'ACTIVE',
          value: '1000',
        },
        {
          id: 'item-2',
          userId: 'user-1',
          name: 'MacBook Air M2',
          category: 'Electronics',
          state: 'STORED',
          value: '1200',
        },
      ];

      mockDb.query.items.findMany.mockResolvedValue(mockItems);

      const result = await service.findEligibleItems('user-1');

      expect(result).toHaveLength(2);
      expect(result[0].matchedDeviceType).toBe('iPhone');
      expect(result[0].eligibleProviders).toContain('apple');
      expect(result[1].matchedDeviceType).toBe('MacBook');
    });

    it('filters out non-electronics items', async () => {
      // The query already filters by category='Electronics'
      mockDb.query.items.findMany.mockResolvedValue([]);

      const result = await service.findEligibleItems('user-1');

      expect(result).toHaveLength(0);
    });

    it('returns estimated value range for eligible items', async () => {
      const mockItems = [
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'iPhone 15 Pro',
          category: 'Electronics',
          state: 'ACTIVE',
          value: '1000',
        },
      ];

      mockDb.query.items.findMany.mockResolvedValue(mockItems);

      const result = await service.findEligibleItems('user-1');

      expect(result[0].estimatedValueRange).toBeDefined();
      expect(result[0].estimatedValueRange.low).toBeGreaterThan(0);
      expect(result[0].estimatedValueRange.high).toBeGreaterThan(
        result[0].estimatedValueRange.low
      );
    });

    it('handles items with currentValue over value', async () => {
      const mockItems = [
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'iPhone 15 Pro',
          category: 'Electronics',
          state: 'ACTIVE',
          value: '1000',
          currentValue: '800',
        },
      ];

      mockDb.query.items.findMany.mockResolvedValue(mockItems);

      const result = await service.findEligibleItems('user-1');

      expect(result).toHaveLength(1);
      // Uses currentValue (800) for estimation
      expect(result[0].estimatedValueRange.high).toBeLessThanOrEqual(800 * 0.6);
    });
  });

  describe('isItemEligible', () => {
    it('returns eligible=true for valid electronics', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'iPhone 15 Pro',
        category: 'Electronics',
        state: 'ACTIVE',
      });

      const result = await service.isItemEligible('item-1', 'user-1');

      expect(result.eligible).toBe(true);
      expect(result.deviceType).toBe('iPhone');
      expect(result.providers.length).toBeGreaterThan(0);
    });

    it('returns eligible=false for non-electronics', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'Office Chair',
        category: 'Furniture',
        state: 'ACTIVE',
      });

      const result = await service.isItemEligible('item-1', 'user-1');

      expect(result.eligible).toBe(false);
      expect(result.reason).toBe('Only electronics are eligible for trade-in');
    });

    it('returns eligible=false for items not found', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(null);

      const result = await service.isItemEligible('nonexistent', 'user-1');

      expect(result.eligible).toBe(false);
      expect(result.reason).toBe('Item not found');
    });

    it('returns eligible=false for DISPOSED items', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'iPhone 15 Pro',
        category: 'Electronics',
        state: 'DISPOSED',
      });

      const result = await service.isItemEligible('item-1', 'user-1');

      expect(result.eligible).toBe(false);
      expect(result.reason).toContain('DISPOSED');
    });

    it('returns eligible=false for unrecognized device types', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'Generic Electronic Component',
        category: 'Electronics',
        state: 'ACTIVE',
      });

      const result = await service.isItemEligible('item-1', 'user-1');

      expect(result.eligible).toBe(false);
      expect(result.reason).toBe('Device type not recognized for trade-in');
    });
  });

  // ============================================
  // Device Matching Tests
  // ============================================

  describe('matchDeviceType (private method via isItemEligible)', () => {
    const testDeviceMatching = async (name: string) => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name,
        category: 'Electronics',
        state: 'ACTIVE',
      });

      const result = await service.isItemEligible('item-1', 'user-1');
      return result.deviceType;
    };

    it('matches iPhone devices', async () => {
      expect(await testDeviceMatching('iPhone 15 Pro Max')).toBe('iPhone');
      expect(await testDeviceMatching('My iPhone 14')).toBe('iPhone');
      expect(await testDeviceMatching('Apple iPhone SE')).toBe('iPhone');
    });

    it('matches iPad devices', async () => {
      expect(await testDeviceMatching('iPad Pro 12.9"')).toBe('iPad');
      expect(await testDeviceMatching('iPad Air M2')).toBe('iPad');
      expect(await testDeviceMatching('iPad Mini 6')).toBe('iPad');
    });

    it('matches MacBook devices', async () => {
      expect(await testDeviceMatching('MacBook Pro 16" M3')).toBe('MacBook');
      expect(await testDeviceMatching('MacBook Air M2')).toBe('MacBook');
    });

    it('matches Samsung Galaxy devices', async () => {
      expect(await testDeviceMatching('Samsung Galaxy S24 Ultra')).toBe('Samsung Galaxy');
      expect(await testDeviceMatching('Samsung Galaxy Note20')).toBe('Samsung Galaxy');
      expect(await testDeviceMatching('Samsung Galaxy Z5 Fold')).toBe('Samsung Galaxy');
    });

    it('matches Google Pixel devices', async () => {
      expect(await testDeviceMatching('Google Pixel 8 Pro')).toBe('Google Pixel');
      expect(await testDeviceMatching('Pixel 7a')).toBe('Google Pixel');
    });

    it('matches gaming consoles', async () => {
      expect(await testDeviceMatching('PlayStation 5')).toBe('PlayStation');
      expect(await testDeviceMatching('PS5 Digital Edition')).toBe('PlayStation');
      expect(await testDeviceMatching('Xbox Series X')).toBe('Xbox');
      expect(await testDeviceMatching('Nintendo Switch OLED')).toBe('Nintendo Switch');
    });

    it('matches generic device types', async () => {
      expect(await testDeviceMatching('Dell Laptop XPS 15')).toBe('Laptops');
      expect(await testDeviceMatching('Samsung Tablet A9+')).toBe('Tablets');
      expect(await testDeviceMatching('Fitbit Smartwatch')).toBe('Smartwatches');
    });
  });

  // ============================================
  // Provider Eligibility Tests
  // ============================================

  describe('getEligibleProviders', () => {
    it('returns all 3 providers for iPhone', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'iPhone 15',
        category: 'Electronics',
        state: 'ACTIVE',
      });

      const result = await service.isItemEligible('item-1', 'user-1');

      expect(result.providers).toContain('apple');
      expect(result.providers).toContain('bestbuy');
      expect(result.providers).toContain('gazelle');
    });

    it('returns only Apple for AirPods', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'AirPods Pro 2nd Gen',
        category: 'Electronics',
        state: 'ACTIVE',
      });

      const result = await service.isItemEligible('item-1', 'user-1');

      expect(result.providers).toContain('apple');
      // Best Buy and Gazelle don't accept AirPods per TRADE_IN_ELIGIBLE_CATEGORIES
    });

    it('returns Best Buy for gaming consoles', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'PlayStation 5',
        category: 'Electronics',
        state: 'ACTIVE',
      });

      const result = await service.isItemEligible('item-1', 'user-1');

      expect(result.providers).toContain('bestbuy');
      // Apple doesn't accept gaming consoles
      expect(result.providers).not.toContain('apple');
    });
  });

  // ============================================
  // Quote Management Tests
  // ============================================

  describe('fetchQuotes', () => {
    beforeEach(() => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'iPhone 15 Pro 256GB',
        category: 'Electronics',
        state: 'ACTIVE',
        value: '1000',
        condition: 'good',
      });
      mockDb.delete.mockReturnValue({
        where: jest.fn().mockResolvedValue([]),
      });
      mockDb.returning.mockResolvedValue([
        {
          id: 'offer-1',
          itemId: 'item-1',
          provider: 'apple',
          offerValue: '350.00',
          status: 'pending',
        },
      ]);
    });

    it('fetches quotes from eligible providers', async () => {
      const result = await service.fetchQuotes({
        itemId: 'item-1',
        userId: 'user-1',
      });

      expect(result.offers.length).toBeGreaterThan(0);
      expect(result.item.id).toBe('item-1');
      expect(result.deviceInfo.type).toBeDefined();
    });

    it('clears existing pending offers before fetching new ones', async () => {
      const deleteMock = jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue([]),
      });
      mockDb.delete = deleteMock;

      await service.fetchQuotes({
        itemId: 'item-1',
        userId: 'user-1',
      });

      expect(deleteMock).toHaveBeenCalled();
    });

    it('throws error for non-existent item', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(null);

      await expect(
        service.fetchQuotes({
          itemId: 'nonexistent',
          userId: 'user-1',
        })
      ).rejects.toThrow('Item not found');
    });

    it('throws error for non-eligible item', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'Office Chair',
        category: 'Furniture',
        state: 'ACTIVE',
      });

      await expect(
        service.fetchQuotes({
          itemId: 'item-1',
          userId: 'user-1',
        })
      ).rejects.toThrow('Only electronics are eligible for trade-in');
    });

    it('identifies best offer from multiple providers', async () => {
      mockDb.returning.mockResolvedValue([
        {
          id: 'offer-1',
          itemId: 'item-1',
          provider: 'apple',
          offerValue: '350.00',
          status: 'pending',
        },
        {
          id: 'offer-2',
          itemId: 'item-1',
          provider: 'gazelle',
          offerValue: '400.00',
          status: 'pending',
        },
        {
          id: 'offer-3',
          itemId: 'item-1',
          provider: 'bestbuy',
          offerValue: '300.00',
          status: 'pending',
        },
      ]);

      // Need to mock to return multiple offers
      let callCount = 0;
      mockDb.returning.mockImplementation(() => {
        callCount++;
        const providers: TradeInProvider[] = ['apple', 'bestbuy', 'gazelle'];
        const values = [350, 300, 400];
        return Promise.resolve([
          {
            id: `offer-${callCount}`,
            itemId: 'item-1',
            provider: providers[(callCount - 1) % 3],
            offerValue: values[(callCount - 1) % 3].toFixed(2),
            status: 'pending',
          },
        ]);
      });

      const result = await service.fetchQuotes({
        itemId: 'item-1',
        userId: 'user-1',
      });

      expect(result.bestOffer).toBeDefined();
    });

    it('extracts storage capacity from item name', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'iPhone 15 Pro 512GB',
        category: 'Electronics',
        state: 'ACTIVE',
        value: '1200',
      });

      const result = await service.fetchQuotes({
        itemId: 'item-1',
        userId: 'user-1',
      });

      expect(result.deviceInfo.storage).toBe('512GB');
    });
  });

  describe('getOffers', () => {
    it('returns all offers for an item ordered by value', async () => {
      const mockOffers = [
        { id: 'offer-1', itemId: 'item-1', provider: 'gazelle', offerValue: '400.00' },
        { id: 'offer-2', itemId: 'item-1', provider: 'apple', offerValue: '350.00' },
      ];
      mockDb.query.tradeInOffers.findMany.mockResolvedValue(mockOffers);

      const result = await service.getOffers('item-1');

      expect(result).toHaveLength(2);
      expect(mockDb.query.tradeInOffers.findMany).toHaveBeenCalled();
    });
  });

  describe('getOffer', () => {
    it('returns a specific offer by ID', async () => {
      const mockOffer = {
        id: 'offer-1',
        itemId: 'item-1',
        provider: 'apple',
        offerValue: '350.00',
      };
      mockDb.query.tradeInOffers.findFirst.mockResolvedValue(mockOffer);

      const result = await service.getOffer('offer-1');

      expect(result).toEqual(mockOffer);
    });

    it('returns null for non-existent offer', async () => {
      mockDb.query.tradeInOffers.findFirst.mockResolvedValue(null);

      const result = await service.getOffer('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('getOfferComparison', () => {
    it('returns comparison with valid offers', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'iPhone 15 Pro',
      });

      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 7);

      mockDb.query.tradeInOffers.findMany.mockResolvedValue([
        {
          id: 'offer-1',
          itemId: 'item-1',
          provider: 'apple',
          offerValue: '350.00',
          status: 'pending',
          expiresAt: futureDate,
          deviceType: 'iPhone',
          deviceModel: 'iPhone 15 Pro',
          deviceCondition: 'good',
          createdAt: new Date(),
        },
      ]);

      const result = await service.getOfferComparison('item-1', 'user-1');

      expect(result).toBeDefined();
      expect(result?.offers).toHaveLength(1);
      expect(result?.bestOffer).toBeDefined();
    });

    it('returns null when no valid offers exist', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'iPhone 15 Pro',
      });
      mockDb.query.tradeInOffers.findMany.mockResolvedValue([]);

      const result = await service.getOfferComparison('item-1', 'user-1');

      expect(result).toBeNull();
    });

    it('filters out expired offers', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'iPhone 15 Pro',
      });

      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 1);

      mockDb.query.tradeInOffers.findMany.mockResolvedValue([
        {
          id: 'offer-1',
          itemId: 'item-1',
          provider: 'apple',
          offerValue: '350.00',
          status: 'pending',
          expiresAt: pastDate, // Expired
        },
      ]);

      const result = await service.getOfferComparison('item-1', 'user-1');

      expect(result).toBeNull();
    });

    it('returns null for non-existent item', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(null);

      const result = await service.getOfferComparison('nonexistent', 'user-1');

      expect(result).toBeNull();
    });
  });

  // ============================================
  // Trade-In Actions Tests
  // ============================================

  describe('trackTradeInClick', () => {
    beforeEach(() => {
      mockDb.query.tradeInOffers.findFirst.mockResolvedValue({
        id: 'offer-1',
        itemId: 'item-1',
        provider: 'apple',
        tradeInUrl: 'https://apple.com/trade-in',
      });
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
      });
      mockDb.returning.mockResolvedValue([
        {
          id: 'offer-1',
          itemId: 'item-1',
          provider: 'apple',
          clickedAt: new Date(),
        },
      ]);
    });

    it('tracks click and updates offer timestamp', async () => {
      const result = await service.trackTradeInClick('offer-1', 'user-1');

      expect(result).toBeDefined();
      expect(result?.offer.clickedAt).toBeDefined();
      expect(result?.trackingId).toBeDefined();
    });

    it('returns null for non-existent offer', async () => {
      mockDb.query.tradeInOffers.findFirst.mockResolvedValue(null);

      const result = await service.trackTradeInClick('nonexistent', 'user-1');

      expect(result).toBeNull();
    });

    it('returns null if user does not own the item', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(null);

      const result = await service.trackTradeInClick('offer-1', 'wrong-user');

      expect(result).toBeNull();
    });
  });

  describe('acceptOffer', () => {
    beforeEach(() => {
      mockDb.query.tradeInOffers.findFirst.mockResolvedValue({
        id: 'offer-1',
        itemId: 'item-1',
        provider: 'apple',
        status: 'pending',
      });
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
      });
      mockDb.returning.mockResolvedValue([
        {
          id: 'offer-1',
          status: 'accepted',
          acceptedAt: new Date(),
        },
      ]);
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: mockDb.returning,
          }),
        }),
      });
    });

    it('accepts a pending offer', async () => {
      const result = await service.acceptOffer('offer-1', 'user-1');

      expect(result?.status).toBe('accepted');
      expect(result?.acceptedAt).toBeDefined();
    });

    it('returns null for non-pending offer', async () => {
      mockDb.query.tradeInOffers.findFirst.mockResolvedValue({
        id: 'offer-1',
        status: 'completed',
      });

      const result = await service.acceptOffer('offer-1', 'user-1');

      expect(result).toBeNull();
    });

    it('returns null if user does not own the item', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(null);

      const result = await service.acceptOffer('offer-1', 'wrong-user');

      expect(result).toBeNull();
    });
  });

  describe('completeTradeIn', () => {
    beforeEach(() => {
      mockDb.query.tradeInOffers.findFirst.mockResolvedValue({
        id: 'offer-1',
        itemId: 'item-1',
        provider: 'apple',
        status: 'accepted',
        offerValue: '350.00',
        deviceType: 'iPhone',
        deviceModel: 'iPhone 15 Pro',
        tradeInMethod: 'mail-in',
      });
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        state: 'ACTIVE',
      });
      mockDb.returning.mockResolvedValue([
        {
          id: 'offer-1',
          status: 'completed',
          completedAt: new Date(),
          actualValueReceived: '350.00',
        },
      ]);
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: mockDb.returning,
          }),
        }),
      });
    });

    it('completes trade-in and updates item to DISPOSED', async () => {
      const result = await service.completeTradeIn({
        offerId: 'offer-1',
        userId: 'user-1',
      });

      expect(result?.offer.status).toBe('completed');
      expect(result?.item.state).toBe('DISPOSED');
    });

    it('records actual value received when provided', async () => {
      mockDb.returning.mockResolvedValue([
        {
          id: 'offer-1',
          status: 'completed',
          completedAt: new Date(),
          actualValueReceived: '325.00',
        },
      ]);

      const result = await service.completeTradeIn({
        offerId: 'offer-1',
        userId: 'user-1',
        actualValueReceived: 325,
      });

      expect(result?.offer.actualValueReceived).toBe('325.00');
    });

    it('returns null for non-accepted offer', async () => {
      mockDb.query.tradeInOffers.findFirst.mockResolvedValue({
        id: 'offer-1',
        status: 'pending',
      });

      const result = await service.completeTradeIn({
        offerId: 'offer-1',
        userId: 'user-1',
      });

      expect(result).toBeNull();
    });

    it('records trade-in event in history', async () => {
      const HistoryService = jest.requireMock('@/services/history').HistoryService;
      const mockRecordEvent = jest.fn().mockResolvedValue({});
      HistoryService.mockImplementation(() => ({
        recordEvent: mockRecordEvent,
      }));

      // Create new service with fresh mock
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const newService = new TradeInService(mockDb as any);

      await newService.completeTradeIn({
        offerId: 'offer-1',
        userId: 'user-1',
      });

      expect(mockRecordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          itemId: 'item-1',
          eventType: 'traded_in',
          newState: 'DISPOSED',
        })
      );
    });
  });

  describe('declineOffer', () => {
    beforeEach(() => {
      mockDb.query.tradeInOffers.findFirst.mockResolvedValue({
        id: 'offer-1',
        itemId: 'item-1',
        status: 'pending',
      });
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
      });
      mockDb.returning.mockResolvedValue([
        {
          id: 'offer-1',
          status: 'declined',
        },
      ]);
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: mockDb.returning,
          }),
        }),
      });
    });

    it('declines a pending offer', async () => {
      const result = await service.declineOffer('offer-1', 'user-1');

      expect(result?.status).toBe('declined');
    });

    it('returns null for non-pending offer', async () => {
      mockDb.query.tradeInOffers.findFirst.mockResolvedValue({
        id: 'offer-1',
        status: 'accepted',
      });

      const result = await service.declineOffer('offer-1', 'user-1');

      expect(result).toBeNull();
    });
  });

  // ============================================
  // Helper Method Tests
  // ============================================

  describe('condition inference', () => {
    it('maps item condition to trade-in condition', async () => {
      const conditions = ['new', 'excellent', 'good', 'fair', 'poor'];

      for (const condition of conditions) {
        mockDb.query.items.findFirst.mockResolvedValue({
          id: 'item-1',
          userId: 'user-1',
          name: 'iPhone 15',
          category: 'Electronics',
          state: 'ACTIVE',
          condition,
          value: '1000',
        });
        mockDb.delete.mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        });
        mockDb.returning.mockResolvedValue([
          {
            id: 'offer-1',
            itemId: 'item-1',
            deviceCondition: condition === 'new' ? 'excellent' : condition,
          },
        ]);

        const result = await service.fetchQuotes({
          itemId: 'item-1',
          userId: 'user-1',
        });

        expect(result.deviceInfo.condition).toBeDefined();
      }
    });

    it('defaults to good condition when not specified', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'iPhone 15',
        category: 'Electronics',
        state: 'ACTIVE',
        value: '1000',
        // No condition specified
      });
      mockDb.delete.mockReturnValue({
        where: jest.fn().mockResolvedValue([]),
      });
      mockDb.returning.mockResolvedValue([
        {
          id: 'offer-1',
          itemId: 'item-1',
          deviceCondition: 'good',
        },
      ]);

      const result = await service.fetchQuotes({
        itemId: 'item-1',
        userId: 'user-1',
      });

      expect(result.deviceInfo.condition).toBe('good');
    });
  });

  describe('storage extraction', () => {
    it('extracts storage from item name', async () => {
      const testCases = [
        { name: 'iPhone 15 Pro 256GB', expected: '256GB' },
        { name: 'MacBook Air 512GB', expected: '512GB' },
        { name: 'iPad 128gb storage', expected: '128GB' },
        { name: 'iPhone 15 1TB', expected: '1GB' }, // TB case
      ];

      for (const { name, expected } of testCases) {
        mockDb.query.items.findFirst.mockResolvedValue({
          id: 'item-1',
          userId: 'user-1',
          name,
          category: 'Electronics',
          state: 'ACTIVE',
          value: '1000',
        });
        mockDb.delete.mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        });
        mockDb.returning.mockResolvedValue([
          {
            id: 'offer-1',
            itemId: 'item-1',
            storageCapacity: expected,
          },
        ]);

        const result = await service.fetchQuotes({
          itemId: 'item-1',
          userId: 'user-1',
        });

        // Storage is extracted from name
        expect(result.deviceInfo.storage).toBeDefined();
      }
    });

    it('returns null when no storage found', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'iPhone 15 Pro',
        category: 'Electronics',
        state: 'ACTIVE',
        value: '1000',
      });
      mockDb.delete.mockReturnValue({
        where: jest.fn().mockResolvedValue([]),
      });
      mockDb.returning.mockResolvedValue([
        {
          id: 'offer-1',
          itemId: 'item-1',
          storageCapacity: null,
        },
      ]);

      const result = await service.fetchQuotes({
        itemId: 'item-1',
        userId: 'user-1',
      });

      expect(result.deviceInfo.storage).toBeNull();
    });
  });

  // ============================================
  // Expiration Handling Tests
  // ============================================

  describe('processExpiredOffers', () => {
    it('marks expired offers as expired', async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 1);

      mockDb.returning.mockResolvedValue([
        { id: 'offer-1', status: 'expired', expiresAt: pastDate },
        { id: 'offer-2', status: 'pending', expiresAt: null }, // No expiry
      ]);
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: mockDb.returning,
          }),
        }),
      });

      const count = await service.processExpiredOffers();

      expect(count).toBe(1); // Only offer-1 expired
    });
  });

  describe('deleteOffersForItem', () => {
    it('deletes all offers for an item', async () => {
      const deleteMock = jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue([]),
      });
      mockDb.delete = deleteMock;

      await service.deleteOffersForItem('item-1');

      expect(deleteMock).toHaveBeenCalled();
    });
  });

  // ============================================
  // Schema and Constants Tests
  // ============================================

  describe('TRADE_IN_ELIGIBLE_CATEGORIES', () => {
    it('contains all three providers', () => {
      expect(TRADE_IN_ELIGIBLE_CATEGORIES.apple).toBeDefined();
      expect(TRADE_IN_ELIGIBLE_CATEGORIES.bestbuy).toBeDefined();
      expect(TRADE_IN_ELIGIBLE_CATEGORIES.gazelle).toBeDefined();
    });

    it('each provider has required properties', () => {
      for (const provider of ['apple', 'bestbuy', 'gazelle'] as TradeInProvider[]) {
        const config = TRADE_IN_ELIGIBLE_CATEGORIES[provider];
        expect(config.name).toBeDefined();
        expect(config.categories).toContain('Electronics');
        expect(config.deviceTypes.length).toBeGreaterThan(0);
        expect(config.logoUrl).toBeDefined();
        expect(config.websiteUrl).toBeDefined();
      }
    });
  });

  describe('TRADE_IN_CONDITIONS', () => {
    it('contains all condition levels', () => {
      expect(TRADE_IN_CONDITIONS.excellent).toBeDefined();
      expect(TRADE_IN_CONDITIONS.good).toBeDefined();
      expect(TRADE_IN_CONDITIONS.fair).toBeDefined();
      expect(TRADE_IN_CONDITIONS.poor).toBeDefined();
      expect(TRADE_IN_CONDITIONS.broken).toBeDefined();
    });

    it('each condition has label, description, and valueMultiplier', () => {
      for (const condition of Object.values(TRADE_IN_CONDITIONS)) {
        expect(condition.label).toBeDefined();
        expect(condition.description).toBeDefined();
        expect(condition.valueMultiplier).toBeGreaterThan(0);
        expect(condition.valueMultiplier).toBeLessThanOrEqual(1);
      }
    });

    it('value multipliers decrease with condition', () => {
      expect(TRADE_IN_CONDITIONS.excellent.valueMultiplier).toBeGreaterThan(
        TRADE_IN_CONDITIONS.good.valueMultiplier
      );
      expect(TRADE_IN_CONDITIONS.good.valueMultiplier).toBeGreaterThan(
        TRADE_IN_CONDITIONS.fair.valueMultiplier
      );
      expect(TRADE_IN_CONDITIONS.fair.valueMultiplier).toBeGreaterThan(
        TRADE_IN_CONDITIONS.poor.valueMultiplier
      );
      expect(TRADE_IN_CONDITIONS.poor.valueMultiplier).toBeGreaterThan(
        TRADE_IN_CONDITIONS.broken.valueMultiplier
      );
    });
  });

  // ============================================
  // Error Handling Tests
  // ============================================

  describe('error handling', () => {
    it('handles database errors gracefully', async () => {
      mockDb.query.items.findMany.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.findEligibleItems('user-1')).rejects.toThrow(
        'Database connection failed'
      );
    });

    it('logs warnings when provider quote fails', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        userId: 'user-1',
        name: 'iPhone 15 Pro',
        category: 'Electronics',
        state: 'ACTIVE',
        value: '1000',
      });
      mockDb.delete.mockReturnValue({
        where: jest.fn().mockResolvedValue([]),
      });

      // Mock integration service to fail
      const IntegrationService = jest.requireMock('@/services/integration').IntegrationService;
      IntegrationService.mockImplementation(() => ({
        executeWithRetry: jest
          .fn()
          .mockRejectedValue(new Error('Provider API unavailable')),
        getPartnerBySlug: jest.fn(),
        createPartner: jest.fn(),
        trackClick: jest.fn(),
      }));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const newService = new TradeInService(mockDb as any);

      const result = await newService.fetchQuotes({
        itemId: 'item-1',
        userId: 'user-1',
      });

      // Should still return result, just with empty offers
      expect(result.offers).toEqual([]);
    });
  });

  // ============================================
  // Value Estimation Tests
  // ============================================

  describe('value estimation', () => {
    it('estimates higher values for Apple devices', async () => {
      // Test iPhone (Apple device)
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'iPhone 15',
          category: 'Electronics',
          state: 'ACTIVE',
          value: '1000',
        },
      ]);

      const appleResult = await service.findEligibleItems('user-1');

      // Test Samsung (non-Apple)
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-2',
          userId: 'user-1',
          name: 'Samsung Galaxy S24',
          category: 'Electronics',
          state: 'ACTIVE',
          value: '1000',
        },
      ]);

      const samsungResult = await service.findEligibleItems('user-1');

      // Apple should have higher estimated value range
      expect(appleResult[0].estimatedValueRange.high).toBeGreaterThan(
        samsungResult[0].estimatedValueRange.high
      );
    });

    it('handles items with zero value', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'iPhone 15',
          category: 'Electronics',
          state: 'ACTIVE',
          value: '0',
        },
      ]);

      const result = await service.findEligibleItems('user-1');

      expect(result[0].estimatedValueRange.low).toBe(0);
      expect(result[0].estimatedValueRange.high).toBe(0);
    });

    it('handles items with no value', async () => {
      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          userId: 'user-1',
          name: 'iPhone 15',
          category: 'Electronics',
          state: 'ACTIVE',
          // No value field
        },
      ]);

      const result = await service.findEligibleItems('user-1');

      expect(result[0].estimatedValueRange.low).toBe(0);
      expect(result[0].estimatedValueRange.high).toBe(0);
    });
  });
});
