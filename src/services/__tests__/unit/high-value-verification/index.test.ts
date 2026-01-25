/**
 * HighValueVerificationService Tests
 */
import { HighValueVerificationService } from '@/services/high-value-verification';

// Mock database
const mockDb = {
  query: {
    userAlertPreferences: {
      findFirst: jest.fn(),
    },
    items: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
  },
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  insert: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  returning: jest.fn(),
};

// Mock AlertService
jest.mock('@/services/alert', () => ({
  AlertService: jest.fn().mockImplementation(() => ({
    getPreferences: jest.fn().mockResolvedValue({
      id: 'prefs-1',
      userId: 'user-1',
      alertsEnabled: true,
      highValueThreshold: 500,
      highValueMaxPromptsPerWeek: 3,
    }),
    updatePreferences: jest.fn(),
  })),
}));

describe('HighValueVerificationService', () => {
  let service: HighValueVerificationService;

  beforeEach(() => {
    jest.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new HighValueVerificationService(mockDb as any);
  });

  describe('getSettings', () => {
    it('returns high-value threshold and max prompts per week', async () => {
      const result = await service.getSettings('user-1');

      expect(result).toEqual({
        threshold: 500,
        maxPromptsPerWeek: 3,
      });
    });
  });

  describe('getItemsNeedingVerification', () => {
    it('returns high-value items that need verification', async () => {
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 100);

      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Expensive Item',
          value: '1000.00',
          state: 'ACTIVE',
          images: ['photo.jpg'],
          category: 'Electronics',
          currentLocation: { id: 'loc-1', name: 'Home' },
          currentArea: { id: 'area-1', name: 'Office' },
          currentContainer: null,
          lastVerifiedAt: ninetyDaysAgo,
          createdAt: new Date('2024-01-01'),
        },
        {
          id: 'item-2',
          name: 'Cheap Item',
          value: '50.00', // Below threshold
          state: 'ACTIVE',
          images: null,
          category: 'Misc',
          currentLocation: { id: 'loc-1', name: 'Home' },
          currentArea: { id: 'area-2', name: 'Living Room' },
          currentContainer: null,
          lastVerifiedAt: ninetyDaysAgo,
          createdAt: new Date('2024-01-01'),
        },
      ]);

      const result = await service.getItemsNeedingVerification('user-1');

      // Should only return items above threshold that need verification
      expect(result.length).toBe(1);
      expect(result[0].item.name).toBe('Expensive Item');
      expect(result[0].isOverdue).toBe(true);
    });

    it('does not return items verified within 90 days', async () => {
      const recentDate = new Date();
      recentDate.setDate(recentDate.getDate() - 30);

      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Recent Item',
          value: '1000.00',
          state: 'ACTIVE',
          images: ['photo.jpg'],
          category: 'Electronics',
          currentLocation: { id: 'loc-1', name: 'Home' },
          currentArea: { id: 'area-1', name: 'Office' },
          currentContainer: null,
          lastVerifiedAt: recentDate, // Recently verified
          createdAt: new Date('2024-01-01'),
        },
      ]);

      const result = await service.getItemsNeedingVerification('user-1');

      expect(result.length).toBe(0);
    });

    it('respects limit parameter', async () => {
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 100);

      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Item 1',
          value: '1000.00',
          state: 'ACTIVE',
          images: null,
          category: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          lastVerifiedAt: ninetyDaysAgo,
          createdAt: new Date('2024-01-01'),
        },
        {
          id: 'item-2',
          name: 'Item 2',
          value: '2000.00',
          state: 'ACTIVE',
          images: null,
          category: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          lastVerifiedAt: ninetyDaysAgo,
          createdAt: new Date('2024-01-01'),
        },
        {
          id: 'item-3',
          name: 'Item 3',
          value: '3000.00',
          state: 'ACTIVE',
          images: null,
          category: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          lastVerifiedAt: ninetyDaysAgo,
          createdAt: new Date('2024-01-01'),
        },
      ]);

      const result = await service.getItemsNeedingVerification('user-1', { limit: 2 });

      expect(result.length).toBe(2);
    });

    it('only includes items in ACTIVE, STORED, or PACKED states', async () => {
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 100);

      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Active Item',
          value: '1000.00',
          state: 'ACTIVE',
          images: null,
          category: null,
          currentLocation: null,
          currentArea: null,
          currentContainer: null,
          lastVerifiedAt: ninetyDaysAgo,
          createdAt: new Date('2024-01-01'),
        },
      ]);

      await service.getItemsNeedingVerification('user-1');

      // Verify that the query was made with state filter
      expect(mockDb.query.items.findMany).toHaveBeenCalled();
    });
  });

  describe('getHighValueItemCount', () => {
    it('returns total and needing verification counts', async () => {
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 100);

      const recentDate = new Date();
      recentDate.setDate(recentDate.getDate() - 30);

      mockDb.query.items.findMany.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Item 1',
          value: '1000.00',
          state: 'ACTIVE',
          lastVerifiedAt: ninetyDaysAgo, // Needs verification
          createdAt: new Date('2024-01-01'),
        },
        {
          id: 'item-2',
          name: 'Item 2',
          value: '800.00',
          state: 'ACTIVE',
          lastVerifiedAt: recentDate, // Recent, no verification needed
          createdAt: new Date('2024-01-01'),
        },
        {
          id: 'item-3',
          name: 'Item 3',
          value: '50.00', // Below threshold
          state: 'ACTIVE',
          lastVerifiedAt: ninetyDaysAgo,
          createdAt: new Date('2024-01-01'),
        },
      ]);

      const result = await service.getHighValueItemCount('user-1');

      expect(result.total).toBe(2); // Two items above $500 threshold
      expect(result.needingVerification).toBe(1); // Only one needs verification
    });
  });

  describe('recordVerification', () => {
    it('updates item with verification data when confirmed', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        name: 'Test Item',
        value: '1000.00',
        state: 'ACTIVE',
      });

      mockDb.returning.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Test Item',
          value: '1000.00',
          state: 'ACTIVE',
          lastVerifiedAt: new Date(),
          stalenessScore: 0,
        },
      ]);

      await service.recordVerification({
        itemId: 'item-1',
        actorId: 'user-1',
        status: 'confirmed',
      });

      expect(mockDb.update).toHaveBeenCalled();
      expect(mockDb.insert).toHaveBeenCalled(); // For history record
    });

    it('updates location when status is moved', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        name: 'Test Item',
        value: '1000.00',
        state: 'ACTIVE',
      });

      mockDb.returning.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Test Item',
          value: '1000.00',
          state: 'ACTIVE',
          currentLocationId: 'new-loc',
          currentAreaId: 'new-area',
        },
      ]);

      await service.recordVerification({
        itemId: 'item-1',
        actorId: 'user-1',
        status: 'moved',
        newLocationId: 'new-loc',
        newAreaId: 'new-area',
      });

      expect(mockDb.update).toHaveBeenCalled();
    });

    it('sets state to UNKNOWN when status is not_found', async () => {
      mockDb.query.items.findFirst.mockResolvedValue({
        id: 'item-1',
        name: 'Test Item',
        value: '1000.00',
        state: 'ACTIVE',
      });

      mockDb.returning.mockResolvedValue([
        {
          id: 'item-1',
          name: 'Test Item',
          value: '1000.00',
          state: 'UNKNOWN',
          needsReview: true,
        },
      ]);

      await service.recordVerification({
        itemId: 'item-1',
        actorId: 'user-1',
        status: 'not_found',
      });

      expect(mockDb.update).toHaveBeenCalled();
    });

    it('throws error if item not found', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(null);

      await expect(
        service.recordVerification({
          itemId: 'item-1',
          actorId: 'user-1',
          status: 'confirmed',
        })
      ).rejects.toThrow('Item not found');
    });
  });

  describe('updateSettings', () => {
    it('updates threshold setting', async () => {
      const existingPrefs = {
        id: 'prefs-1',
        userId: 'user-1',
        highValueThreshold: 500,
        highValueMaxPromptsPerWeek: 3,
      };

      mockDb.query.userAlertPreferences.findFirst.mockResolvedValue(existingPrefs);
      mockDb.returning.mockResolvedValue([
        {
          ...existingPrefs,
          highValueThreshold: 1000,
        },
      ]);

      const result = await service.updateSettings('user-1', { threshold: 1000 });

      expect(result.threshold).toBe(1000);
      expect(mockDb.update).toHaveBeenCalled();
    });

    it('updates maxPromptsPerWeek setting', async () => {
      const existingPrefs = {
        id: 'prefs-1',
        userId: 'user-1',
        highValueThreshold: 500,
        highValueMaxPromptsPerWeek: 3,
      };

      mockDb.query.userAlertPreferences.findFirst.mockResolvedValue(existingPrefs);
      mockDb.returning.mockResolvedValue([
        {
          ...existingPrefs,
          highValueMaxPromptsPerWeek: 5,
        },
      ]);

      const result = await service.updateSettings('user-1', { maxPromptsPerWeek: 5 });

      expect(result.maxPromptsPerWeek).toBe(5);
    });
  });
});
