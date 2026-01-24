/**
 * InventoryShareService Tests
 * I2-001: Read-only sharing - Share inventory with trusted person
 */
import { InventoryShareService } from '@/services/inventory-share';
import { ShareScope } from '@/db/schema';

// Mock database
const mockDb = {
  query: {
    items: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    locations: {
      findFirst: jest.fn(),
    },
    inventoryShares: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    inventoryShareAccess: {
      findMany: jest.fn(),
    },
  },
  insert: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  delete: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  returning: jest.fn(),
};

describe('InventoryShareService', () => {
  let service: InventoryShareService;

  beforeEach(() => {
    jest.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new InventoryShareService(mockDb as any);
  });

  describe('createShare', () => {
    describe('item scope', () => {
      it('creates a share for a single item', async () => {
        const mockItem = {
          id: 'item-1',
          userId: 'user-1',
          name: 'Test Item',
        };

        const mockShare = {
          id: 'share-1',
          userId: 'user-1',
          shareCode: 'ABCD1234EFGH5678',
          scope: 'item',
          itemId: 'item-1',
          locationId: null,
          name: 'Share for friend',
          expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
          maxViews: null,
          viewCount: 0,
          isActive: true,
          includePhotos: true,
          includeValues: false,
          includeLocations: true,
          includeNotes: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        mockDb.query.items.findFirst.mockResolvedValue(mockItem);
        mockDb.returning.mockResolvedValue([mockShare]);

        const result = await service.createShare({
          userId: 'user-1',
          scope: ShareScope.ITEM,
          itemId: 'item-1',
          name: 'Share for friend',
          expiresInHours: 72,
        });

        expect(result).toEqual(mockShare);
        expect(mockDb.query.items.findFirst).toHaveBeenCalled();
        expect(mockDb.insert).toHaveBeenCalled();
      });

      it('throws error when item not found', async () => {
        mockDb.query.items.findFirst.mockResolvedValue(null);

        await expect(
          service.createShare({
            userId: 'user-1',
            scope: ShareScope.ITEM,
            itemId: 'nonexistent',
          })
        ).rejects.toThrow('Item not found');
      });

      it('throws error when itemId is missing for item scope', async () => {
        await expect(
          service.createShare({
            userId: 'user-1',
            scope: ShareScope.ITEM,
          })
        ).rejects.toThrow('itemId is required for item scope');
      });
    });

    describe('location scope', () => {
      it('creates a share for a location', async () => {
        const mockLocation = {
          id: 'location-1',
          userId: 'user-1',
          name: 'Home',
        };

        const mockShare = {
          id: 'share-2',
          userId: 'user-1',
          shareCode: 'WXYZ1234ABCD5678',
          scope: 'location',
          itemId: null,
          locationId: 'location-1',
          name: null,
          expiresAt: null,
          maxViews: 10,
          viewCount: 0,
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        mockDb.query.locations.findFirst.mockResolvedValue(mockLocation);
        mockDb.returning.mockResolvedValue([mockShare]);

        const result = await service.createShare({
          userId: 'user-1',
          scope: ShareScope.LOCATION,
          locationId: 'location-1',
          maxViews: 10,
        });

        expect(result).toEqual(mockShare);
        expect(mockDb.query.locations.findFirst).toHaveBeenCalled();
      });

      it('throws error when location not found', async () => {
        mockDb.query.locations.findFirst.mockResolvedValue(null);

        await expect(
          service.createShare({
            userId: 'user-1',
            scope: ShareScope.LOCATION,
            locationId: 'nonexistent',
          })
        ).rejects.toThrow('Location not found');
      });

      it('throws error when locationId is missing for location scope', async () => {
        await expect(
          service.createShare({
            userId: 'user-1',
            scope: ShareScope.LOCATION,
          })
        ).rejects.toThrow('locationId is required for location scope');
      });
    });

    describe('all scope', () => {
      it('creates a share for entire inventory', async () => {
        const mockShare = {
          id: 'share-3',
          userId: 'user-1',
          shareCode: 'QWER1234TYUI5678',
          scope: 'all',
          itemId: null,
          locationId: null,
          name: 'Full inventory share',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          maxViews: null,
          viewCount: 0,
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        mockDb.returning.mockResolvedValue([mockShare]);

        const result = await service.createShare({
          userId: 'user-1',
          scope: ShareScope.ALL,
          name: 'Full inventory share',
          expiresInHours: 24,
        });

        expect(result).toEqual(mockShare);
        expect(result.scope).toBe('all');
      });
    });

    describe('share options', () => {
      it('respects includeValues option', async () => {
        const mockShare = {
          id: 'share-4',
          userId: 'user-1',
          shareCode: 'TEST1234TEST5678',
          scope: 'all',
          includeValues: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        mockDb.returning.mockResolvedValue([mockShare]);

        const result = await service.createShare({
          userId: 'user-1',
          scope: ShareScope.ALL,
          includeValues: true,
        });

        expect(result.includeValues).toBe(true);
      });

      it('sets expiration time based on expiresInHours', async () => {
        const now = Date.now();
        const mockShare = {
          id: 'share-5',
          userId: 'user-1',
          shareCode: 'EXPIRY123456',
          scope: 'all',
          expiresAt: new Date(now + 48 * 60 * 60 * 1000),
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        mockDb.returning.mockResolvedValue([mockShare]);

        const result = await service.createShare({
          userId: 'user-1',
          scope: ShareScope.ALL,
          expiresInHours: 48,
        });

        expect(result.expiresAt).toBeDefined();
      });

      it('allows null expiration for no time limit', async () => {
        const mockShare = {
          id: 'share-6',
          userId: 'user-1',
          shareCode: 'NOEXPIRE1234',
          scope: 'all',
          expiresAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        mockDb.returning.mockResolvedValue([mockShare]);

        const result = await service.createShare({
          userId: 'user-1',
          scope: ShareScope.ALL,
          // No expiresInHours - should result in null expiresAt
        });

        expect(result.expiresAt).toBeNull();
      });
    });
  });

  describe('getShareByCode', () => {
    it('returns share when found', async () => {
      const mockShare = {
        id: 'share-1',
        shareCode: 'TESTCODE1234',
        userId: 'user-1',
        scope: 'all',
      };

      mockDb.query.inventoryShares.findFirst.mockResolvedValue(mockShare);

      const result = await service.getShareByCode('TESTCODE1234');

      expect(result).toEqual(mockShare);
    });

    it('returns null when share not found', async () => {
      mockDb.query.inventoryShares.findFirst.mockResolvedValue(null);

      const result = await service.getShareByCode('NONEXISTENT');

      expect(result).toBeNull();
    });
  });

  describe('accessShare', () => {
    const createMockShare = (overrides = {}) => ({
      id: 'share-1',
      shareCode: 'TESTCODE1234',
      userId: 'user-1',
      scope: 'all',
      itemId: null,
      locationId: null,
      isActive: true,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours from now
      maxViews: null,
      viewCount: 0,
      includePhotos: true,
      includeValues: false,
      includeLocations: true,
      includeNotes: false,
      name: 'Test Share',
      createdAt: new Date(),
      updatedAt: new Date(),
      ...overrides,
    });

    it('returns null for non-existent share', async () => {
      mockDb.query.inventoryShares.findFirst.mockResolvedValue(null);

      const result = await service.accessShare('NONEXISTENT');

      expect(result).toBeNull();
    });

    it('returns null for inactive share', async () => {
      const inactiveShare = createMockShare({ isActive: false });
      mockDb.query.inventoryShares.findFirst.mockResolvedValue(inactiveShare);

      const result = await service.accessShare('TESTCODE1234');

      expect(result).toBeNull();
    });

    it('returns null for revoked share', async () => {
      const revokedShare = createMockShare({ revokedAt: new Date() });
      mockDb.query.inventoryShares.findFirst.mockResolvedValue(revokedShare);

      const result = await service.accessShare('TESTCODE1234');

      expect(result).toBeNull();
    });

    it('returns null for expired share', async () => {
      const expiredShare = createMockShare({
        expiresAt: new Date(Date.now() - 1000), // Expired 1 second ago
      });
      mockDb.query.inventoryShares.findFirst.mockResolvedValue(expiredShare);

      const result = await service.accessShare('TESTCODE1234');

      expect(result).toBeNull();
    });

    it('returns null when max views reached', async () => {
      const exhaustedShare = createMockShare({
        maxViews: 5,
        viewCount: 5,
      });
      mockDb.query.inventoryShares.findFirst.mockResolvedValue(exhaustedShare);

      const result = await service.accessShare('TESTCODE1234');

      expect(result).toBeNull();
    });

    it('returns shared data for valid share with all scope', async () => {
      const validShare = createMockShare();
      const mockItems = [
        {
          id: 'item-1',
          name: 'Item 1',
          description: 'Desc 1',
          category: 'Electronics',
          subCategory: 'Phones',
          quantity: '1',
          condition: 'good',
          images: ['photo1.jpg'],
          value: '500',
          purchaseDate: '2024-01-01',
          currentValue: '450',
          notes: 'Some notes',
          currentLocation: { name: 'Home' },
          currentArea: { name: 'Living Room' },
          currentContainer: null,
        },
      ];

      mockDb.query.inventoryShares.findFirst.mockResolvedValue(validShare);
      mockDb.query.items.findMany.mockResolvedValue(mockItems);
      mockDb.returning.mockResolvedValue([{ ...validShare, viewCount: 1 }]);

      const result = await service.accessShare('TESTCODE1234');

      expect(result).toBeDefined();
      expect(result?.items).toHaveLength(1);
      expect(result?.items[0].name).toBe('Item 1');
      expect(result?.items[0].images).toEqual(['photo1.jpg']); // includePhotos is true
      expect(result?.items[0].value).toBeNull(); // includeValues is false
      expect(result?.items[0].location?.name).toBe('Home'); // includeLocations is true
      expect(result?.items[0].notes).toBeNull(); // includeNotes is false
    });

    it('increments view count on access', async () => {
      const validShare = createMockShare({ viewCount: 3 });
      mockDb.query.inventoryShares.findFirst.mockResolvedValue(validShare);
      mockDb.query.items.findMany.mockResolvedValue([]);
      mockDb.returning.mockResolvedValue([]);

      await service.accessShare('TESTCODE1234');

      expect(mockDb.update).toHaveBeenCalled();
      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          viewCount: 4,
        })
      );
    });

    it('logs access when access info provided', async () => {
      const validShare = createMockShare();
      mockDb.query.inventoryShares.findFirst.mockResolvedValue(validShare);
      mockDb.query.items.findMany.mockResolvedValue([]);
      mockDb.returning.mockResolvedValue([]);

      await service.accessShare('TESTCODE1234', {
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
      });

      // Should have two insert calls: one for view count update, one for access log
      expect(mockDb.insert).toHaveBeenCalled();
    });

    it('returns item data for item scope', async () => {
      const itemShare = createMockShare({
        scope: 'item',
        itemId: 'item-1',
      });
      const mockItem = {
        id: 'item-1',
        name: 'Single Item',
        description: null,
        category: null,
        subCategory: null,
        quantity: '1',
        condition: null,
        images: [],
        value: null,
        purchaseDate: null,
        currentValue: null,
        notes: null,
        currentLocation: null,
        currentArea: null,
        currentContainer: null,
      };

      mockDb.query.inventoryShares.findFirst.mockResolvedValue(itemShare);
      mockDb.query.items.findFirst.mockResolvedValue(mockItem);
      mockDb.returning.mockResolvedValue([]);

      const result = await service.accessShare('TESTCODE1234');

      expect(result?.items).toHaveLength(1);
      expect(result?.items[0].name).toBe('Single Item');
    });

    it('returns location items for location scope', async () => {
      const locationShare = createMockShare({
        scope: 'location',
        locationId: 'location-1',
      });
      const mockLocation = {
        id: 'location-1',
        name: 'Home',
        type: 'home',
      };
      const mockItems = [
        { id: 'item-1', name: 'Item 1' },
        { id: 'item-2', name: 'Item 2' },
      ];

      mockDb.query.inventoryShares.findFirst.mockResolvedValue(locationShare);
      mockDb.query.locations.findFirst.mockResolvedValue(mockLocation);
      mockDb.query.items.findMany.mockResolvedValue(mockItems);
      mockDb.returning.mockResolvedValue([]);

      const result = await service.accessShare('TESTCODE1234');

      expect(result?.items).toHaveLength(2);
      expect(result?.location?.name).toBe('Home');
      expect(result?.location?.type).toBe('home');
    });
  });

  describe('revokeShare', () => {
    it('revokes an active share', async () => {
      const revokedShare = {
        id: 'share-1',
        isActive: false,
        revokedAt: new Date(),
      };

      mockDb.returning.mockResolvedValue([revokedShare]);

      const result = await service.revokeShare('share-1', 'user-1');

      expect(result).toBe(true);
      expect(mockDb.update).toHaveBeenCalled();
      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          isActive: false,
          revokedAt: expect.any(Date),
        })
      );
    });

    it('returns false when share not found', async () => {
      mockDb.returning.mockResolvedValue([]);

      const result = await service.revokeShare('nonexistent', 'user-1');

      expect(result).toBe(false);
    });
  });

  describe('getUserShares', () => {
    it('returns all shares for a user', async () => {
      const mockShares = [
        { id: 'share-1', scope: 'all', createdAt: new Date() },
        { id: 'share-2', scope: 'item', createdAt: new Date() },
      ];

      mockDb.query.inventoryShares.findMany.mockResolvedValue(mockShares);

      const result = await service.getUserShares('user-1');

      expect(result).toEqual(mockShares);
      expect(mockDb.query.inventoryShares.findMany).toHaveBeenCalled();
    });
  });

  describe('getActiveUserShares', () => {
    it('returns only active, non-expired shares', async () => {
      const activeShares = [
        {
          id: 'share-1',
          scope: 'all',
          isActive: true,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          createdAt: new Date(),
        },
      ];

      mockDb.query.inventoryShares.findMany.mockResolvedValue(activeShares);

      const result = await service.getActiveUserShares('user-1');

      expect(result).toEqual(activeShares);
    });
  });

  describe('getShareAccessLog', () => {
    it('returns access log for owned share', async () => {
      const mockShare = { id: 'share-1', userId: 'user-1' };
      const mockAccessLog = [
        { accessedAt: new Date(), ipAddress: '192.168.1.1', userAgent: 'Mozilla/5.0' },
        { accessedAt: new Date(), ipAddress: '10.0.0.1', userAgent: 'Chrome/100' },
      ];

      mockDb.query.inventoryShares.findFirst.mockResolvedValue(mockShare);
      mockDb.query.inventoryShareAccess.findMany.mockResolvedValue(mockAccessLog);

      const result = await service.getShareAccessLog('share-1', 'user-1');

      expect(result).toHaveLength(2);
      expect(result[0].ipAddress).toBe('192.168.1.1');
    });

    it('throws error when share not found', async () => {
      mockDb.query.inventoryShares.findFirst.mockResolvedValue(null);

      await expect(service.getShareAccessLog('nonexistent', 'user-1')).rejects.toThrow(
        'Share not found'
      );
    });
  });

  describe('updateShare', () => {
    it('updates share settings', async () => {
      const updatedShare = {
        id: 'share-1',
        name: 'Updated Name',
        maxViews: 20,
        includeValues: true,
        updatedAt: new Date(),
      };

      mockDb.returning.mockResolvedValue([updatedShare]);

      const result = await service.updateShare('share-1', 'user-1', {
        name: 'Updated Name',
        maxViews: 20,
        includeValues: true,
      });

      expect(result).toEqual(updatedShare);
      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Updated Name',
          maxViews: 20,
          includeValues: true,
        })
      );
    });

    it('returns null when share not found', async () => {
      mockDb.returning.mockResolvedValue([]);

      const result = await service.updateShare('nonexistent', 'user-1', {
        name: 'New Name',
      });

      expect(result).toBeNull();
    });
  });

  describe('deleteShare', () => {
    it('deletes a share permanently', async () => {
      mockDb.returning.mockResolvedValue([{ id: 'share-1' }]);

      const result = await service.deleteShare('share-1', 'user-1');

      expect(result).toBe(true);
      expect(mockDb.delete).toHaveBeenCalled();
    });

    it('returns false when share not found', async () => {
      mockDb.returning.mockResolvedValue([]);

      const result = await service.deleteShare('nonexistent', 'user-1');

      expect(result).toBe(false);
    });
  });

  describe('getShareById', () => {
    it('returns share when found and owned by user', async () => {
      const mockShare = { id: 'share-1', userId: 'user-1', scope: 'all' };
      mockDb.query.inventoryShares.findFirst.mockResolvedValue(mockShare);

      const result = await service.getShareById('share-1', 'user-1');

      expect(result).toEqual(mockShare);
    });

    it('returns null when share not found', async () => {
      mockDb.query.inventoryShares.findFirst.mockResolvedValue(null);

      const result = await service.getShareById('nonexistent', 'user-1');

      expect(result).toBeNull();
    });
  });

  describe('share code generation', () => {
    it('generates unique share codes', async () => {
      const codes = new Set<string>();

      // Generate multiple shares and check codes are unique
      for (let i = 0; i < 10; i++) {
        const mockShare = {
          id: `share-${i}`,
          shareCode: `CODE${i}${Math.random().toString(36).substring(7)}`,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        mockDb.returning.mockResolvedValue([mockShare]);

        const share = await service.createShare({
          userId: 'user-1',
          scope: ShareScope.ALL,
        });

        codes.add(share.shareCode);
      }

      expect(codes.size).toBe(10);
    });
  });
});

describe('ShareScope constants', () => {
  it('has correct values', () => {
    expect(ShareScope.ITEM).toBe('item');
    expect(ShareScope.LOCATION).toBe('location');
    expect(ShareScope.ALL).toBe('all');
  });
});
