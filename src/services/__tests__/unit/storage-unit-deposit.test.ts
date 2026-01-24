/**
 * StorageUnitService Tests
 * G2-001: Deposit workflow - Track what went in and where placed
 */
import { StorageUnitService } from '@/services/storage-unit';
import { LocationType } from '@/db/schema';

// Mock history service
jest.mock('@/services/history', () => ({
  HistoryService: jest.fn().mockImplementation(() => ({
    recordEvent: jest.fn().mockResolvedValue({ id: 'history-1' }),
  })),
}));

// Create mock database
const createMockDb = () => ({
  query: {
    locations: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    areas: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    items: {
      findFirst: jest.fn(),
    },
    containers: {
      findFirst: jest.fn(),
    },
  },
  insert: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  delete: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  returning: jest.fn(),
});

describe('StorageUnitService', () => {
  let service: StorageUnitService;
  let mockDb: ReturnType<typeof createMockDb>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockDb = createMockDb();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new StorageUnitService(mockDb as any);
  });

  describe('depositItem', () => {
    it('deposits an item into storage unit', async () => {
      const mockItem = {
        id: 'item-1',
        state: 'ACTIVE',
        currentLocationId: 'location-1',
        currentAreaId: 'area-1',
        currentContainerId: null,
      };

      mockDb.query.items.findFirst.mockResolvedValue(mockItem);
      mockDb.returning.mockResolvedValue([
        { ...mockItem, state: 'STORED', currentLocationId: 'storage-1' },
      ]);

      const result = await service.depositItem({
        itemId: 'item-1',
        storageUnitId: 'storage-1',
        zoneId: 'zone-1',
        actorId: 'user-1',
        evidencePhotoUrl: 'https://example.com/photo.jpg',
        notes: 'Test deposit',
      });

      expect(result.state).toBe('STORED');
      expect(mockDb.update).toHaveBeenCalled();
    });

    it('throws error when item not found', async () => {
      mockDb.query.items.findFirst.mockResolvedValue(null);

      await expect(
        service.depositItem({
          itemId: 'nonexistent',
          storageUnitId: 'storage-1',
        })
      ).rejects.toThrow('Item not found');
    });
  });

  describe('depositContainers', () => {
    it('deposits multiple containers with items into storage unit', async () => {
      const mockContainer = {
        id: 'container-1',
        name: 'Box 1',
        items: [
          { id: 'item-1', state: 'ACTIVE', currentLocationId: 'loc-1', currentAreaId: null, currentContainerId: 'container-1' },
          { id: 'item-2', state: 'ACTIVE', currentLocationId: 'loc-1', currentAreaId: null, currentContainerId: 'container-1' },
        ],
      };

      mockDb.query.containers.findFirst.mockResolvedValue(mockContainer);
      mockDb.returning.mockResolvedValue([{ ...mockContainer, currentLocationId: 'storage-1' }]);

      const result = await service.depositContainers({
        storageUnitId: 'storage-1',
        containers: [{ containerId: 'container-1', zoneId: 'zone-1' }],
        actorId: 'user-1',
        evidencePhotoUrl: 'https://example.com/photo.jpg',
        notes: 'Test deposit',
      });

      expect(result.totalContainers).toBe(1);
      expect(result.totalItemsUpdated).toBe(2);
      expect(result.deposited).toHaveLength(1);
      expect(result.depositedAt).toBeDefined();
    });

    it('deposits container without items', async () => {
      const mockContainer = {
        id: 'container-1',
        name: 'Empty Box',
        items: [],
      };

      mockDb.query.containers.findFirst.mockResolvedValue(mockContainer);
      mockDb.returning.mockResolvedValue([{ ...mockContainer, currentLocationId: 'storage-1' }]);

      const result = await service.depositContainers({
        storageUnitId: 'storage-1',
        containers: [{ containerId: 'container-1' }],
        actorId: 'user-1',
      });

      expect(result.totalContainers).toBe(1);
      expect(result.totalItemsUpdated).toBe(0);
    });

    it('deposits multiple containers to different zones', async () => {
      const mockContainer1 = {
        id: 'container-1',
        name: 'Box 1',
        items: [{ id: 'item-1', state: 'ACTIVE', currentLocationId: 'loc-1', currentAreaId: null, currentContainerId: 'container-1' }],
      };
      const mockContainer2 = {
        id: 'container-2',
        name: 'Box 2',
        items: [{ id: 'item-2', state: 'ACTIVE', currentLocationId: 'loc-1', currentAreaId: null, currentContainerId: 'container-2' }],
      };

      mockDb.query.containers.findFirst
        .mockResolvedValueOnce(mockContainer1)
        .mockResolvedValueOnce(mockContainer2);
      mockDb.returning
        .mockResolvedValueOnce([{ ...mockContainer1, currentLocationId: 'storage-1' }])
        .mockResolvedValueOnce([{ ...mockContainer2, currentLocationId: 'storage-1' }]);

      const result = await service.depositContainers({
        storageUnitId: 'storage-1',
        containers: [
          { containerId: 'container-1', zoneId: 'zone-1' },
          { containerId: 'container-2', zoneId: 'zone-2' },
        ],
        actorId: 'user-1',
      });

      expect(result.totalContainers).toBe(2);
      expect(result.totalItemsUpdated).toBe(2);
    });

    it('throws error when container not found', async () => {
      mockDb.query.containers.findFirst.mockResolvedValue(null);

      await expect(
        service.depositContainers({
          storageUnitId: 'storage-1',
          containers: [{ containerId: 'nonexistent' }],
          actorId: 'user-1',
        })
      ).rejects.toThrow('Container nonexistent not found');
    });
  });

  describe('retrieveItem', () => {
    it('retrieves item from storage and changes state to ACTIVE', async () => {
      const mockItem = {
        id: 'item-1',
        state: 'STORED',
        currentLocationId: 'storage-1',
        currentAreaId: 'zone-1',
        currentContainerId: 'container-1',
      };

      mockDb.query.items.findFirst.mockResolvedValue(mockItem);
      mockDb.returning.mockResolvedValue([
        { ...mockItem, state: 'ACTIVE', currentLocationId: 'home-1' },
      ]);

      const result = await service.retrieveItem({
        itemId: 'item-1',
        toLocationId: 'home-1',
        actorId: 'user-1',
      });

      expect(result.state).toBe('ACTIVE');
    });

    it('throws error when item is not in storage', async () => {
      const mockItem = {
        id: 'item-1',
        state: 'ACTIVE',
      };

      mockDb.query.items.findFirst.mockResolvedValue(mockItem);

      await expect(
        service.retrieveItem({
          itemId: 'item-1',
          toLocationId: 'home-1',
        })
      ).rejects.toThrow('Item is not in storage');
    });
  });

  describe('createStorageUnit', () => {
    it('creates a storage unit with all fields', async () => {
      const storageUnit = {
        id: 'storage-1',
        name: 'My Storage Unit',
        type: LocationType.STORAGE_UNIT,
        facilityName: 'ABC Storage',
        unitNumber: '101',
        address: '123 Main St',
        accessCode: '1234',
        notes: 'Climate controlled',
        monthlyCost: '150.00',
        costStartDate: '2026-01-01',
      };

      mockDb.returning.mockResolvedValue([storageUnit]);

      const result = await service.createStorageUnit({
        userId: 'user-1',
        name: 'My Storage Unit',
        facilityName: 'ABC Storage',
        unitNumber: '101',
        address: '123 Main St',
        accessCode: '1234',
        notes: 'Climate controlled',
        monthlyCost: '150.00',
        costStartDate: '2026-01-01',
      });

      expect(result.name).toBe('My Storage Unit');
      expect(result.type).toBe(LocationType.STORAGE_UNIT);
      expect(mockDb.insert).toHaveBeenCalled();
    });
  });

  describe('createZone', () => {
    it('creates a zone within a storage unit', async () => {
      const mockStorageUnit = {
        id: 'storage-1',
        type: LocationType.STORAGE_UNIT,
        userId: 'user-1',
      };

      mockDb.query.locations.findFirst.mockResolvedValue(mockStorageUnit);
      mockDb.returning.mockResolvedValue([
        { id: 'zone-1', name: 'Shelf A', type: 'shelf' },
      ]);

      const result = await service.createZone({
        storageUnitId: 'storage-1',
        userId: 'user-1',
        name: 'Shelf A',
        type: 'shelf',
      });

      expect(result.name).toBe('Shelf A');
      expect(result.type).toBe('shelf');
    });

    it('throws error when storage unit not found', async () => {
      mockDb.query.locations.findFirst.mockResolvedValue(null);

      await expect(
        service.createZone({
          storageUnitId: 'nonexistent',
          userId: 'user-1',
          name: 'Shelf A',
        })
      ).rejects.toThrow('Storage unit not found');
    });
  });

  describe('getStorageUnitDashboard', () => {
    it('returns dashboard data with zones and stats', async () => {
      const mockStorageUnit = {
        id: 'storage-1',
        name: 'My Storage',
        type: LocationType.STORAGE_UNIT,
        userId: 'user-1',
        facilityName: 'ABC Storage',
        unitNumber: '101',
        items: [
          { id: 'item-1', currentAreaId: 'zone-1' },
          { id: 'item-2', currentAreaId: null },
        ],
        containers: [
          { id: 'container-1', currentAreaId: 'zone-1' },
        ],
        areas: [],
      };

      const mockZones = [
        { id: 'zone-1', name: 'Shelf A', type: 'shelf', items: [{ id: 'item-1' }], containers: [{ id: 'container-1' }] },
      ];

      mockDb.query.locations.findFirst.mockResolvedValue(mockStorageUnit);
      mockDb.query.areas.findMany.mockResolvedValue(mockZones);

      const result = await service.getStorageUnitDashboard('storage-1', 'user-1');

      expect(result.storageUnit.name).toBe('My Storage');
      expect(result.stats.totalItems).toBe(2);
      expect(result.stats.totalContainers).toBe(1);
      expect(result.stats.totalZones).toBe(1);
      expect(result.stats.unzonedItemCount).toBe(1);
      expect(result.zones).toHaveLength(1);
    });

    it('throws error when storage unit not found', async () => {
      mockDb.query.locations.findFirst.mockResolvedValue(null);

      await expect(service.getStorageUnitDashboard('nonexistent', 'user-1')).rejects.toThrow(
        'Storage unit not found'
      );
    });
  });
});
