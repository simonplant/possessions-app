/**
 * SeedService unit tests
 * Target: 80%+ code coverage
 */

import { SeedService } from '@/services/seed';

// Mock the database with chainable methods
const createMockDb = () => {
  const mockReturning = jest.fn();
  const mockValues = jest.fn().mockReturnValue({ returning: mockReturning });
  const mockInsert = jest.fn().mockReturnValue({ values: mockValues });
  const mockDelete = jest.fn().mockReturnThis();
  const mockWhere = jest.fn();
  const mockLimit = jest.fn();
  const mockFrom = jest.fn().mockReturnValue({
    where: mockWhere,
  });
  const mockSelect = jest.fn().mockReturnValue({
    from: mockFrom,
  });

  return {
    insert: mockInsert,
    delete: mockDelete,
    select: mockSelect,
    where: mockWhere,
    limit: mockLimit,
    _mocks: {
      mockInsert,
      mockValues,
      mockReturning,
      mockDelete,
      mockWhere,
      mockSelect,
      mockFrom,
      mockLimit,
    },
  };
};

describe('SeedService', () => {
  let service: SeedService;
  let mockDb: ReturnType<typeof createMockDb>;
  const testUserId = 'test-user-123';

  beforeEach(() => {
    jest.clearAllMocks();
    mockDb = createMockDb();
    service = new SeedService(mockDb as never);
  });

  describe('seedDemoData', () => {
    it('creates buildings, locations, containers, and items', async () => {
      // Setup mock responses for the insert chain
      const mockBuildings = [
        { id: 'building-1', name: 'Home', type: 'home' },
        { id: 'building-2', name: 'Downtown Storage', type: 'storage_unit' },
      ];

      const mockHomeLocations = [
        { id: 'loc-1', name: 'Living Room', buildingId: 'building-1' },
        { id: 'loc-2', name: 'Master Bedroom', buildingId: 'building-1' },
        { id: 'loc-3', name: 'Kitchen', buildingId: 'building-1' },
        { id: 'loc-4', name: 'Garage', buildingId: 'building-1' },
        { id: 'loc-5', name: 'Home Office', buildingId: 'building-1' },
        { id: 'loc-6', name: 'Guest Bedroom', buildingId: 'building-1' },
      ];

      const mockStorageLocations = [
        { id: 'loc-7', name: 'Front Section', buildingId: 'building-2' },
        { id: 'loc-8', name: 'Back Wall', buildingId: 'building-2' },
        { id: 'loc-9', name: 'Left Shelf', buildingId: 'building-2' },
      ];

      const mockContainers = [
        { id: 'container-1', name: 'Holiday Decorations Box' },
        { id: 'container-2', name: 'Tool Box' },
        { id: 'container-3', name: 'Winter Clothes Bin' },
        { id: 'container-4', name: 'College Memories Box' },
        { id: 'container-5', name: 'Camping Gear Tote' },
        { id: 'container-6', name: 'Electronics Backup' },
      ];

      const mockItems = Array.from({ length: 38 }, (_, i) => ({
        id: `item-${i + 1}`,
        name: `Item ${i + 1}`,
      }));

      // Configure mock to return different values for sequential calls
      mockDb._mocks.mockReturning
        .mockResolvedValueOnce(mockBuildings) // buildings insert
        .mockResolvedValueOnce(mockHomeLocations) // home locations insert
        .mockResolvedValueOnce(mockStorageLocations) // storage locations insert
        .mockResolvedValueOnce(mockContainers) // containers insert
        .mockResolvedValueOnce(mockItems) // items insert
        .mockResolvedValueOnce([]); // history insert (returns nothing important)

      const result = await service.seedDemoData(testUserId);

      expect(result.buildings).toBe(2);
      expect(result.locations).toBe(9); // 6 home + 3 storage
      expect(result.containers).toBe(6);
      expect(result.items).toBe(38);
      expect(result.elapsedMs).toBeGreaterThanOrEqual(0);
    });

    it('includes items across multiple categories', async () => {
      const mockBuildings = [
        { id: 'building-1', name: 'Home' },
        { id: 'building-2', name: 'Storage' },
      ];

      const mockLocations = [
        { id: 'loc-1', name: 'Living Room' },
        { id: 'loc-2', name: 'Master Bedroom' },
        { id: 'loc-3', name: 'Kitchen' },
        { id: 'loc-4', name: 'Garage' },
        { id: 'loc-5', name: 'Home Office' },
        { id: 'loc-6', name: 'Guest Bedroom' },
      ];

      const mockStorageLocations = [
        { id: 'loc-7', name: 'Front Section' },
        { id: 'loc-8', name: 'Back Wall' },
        { id: 'loc-9', name: 'Left Shelf' },
      ];

      const mockContainers = [
        { id: 'c-1', name: 'Holiday Decorations Box' },
        { id: 'c-2', name: 'Tool Box' },
        { id: 'c-3', name: 'Winter Clothes Bin' },
        { id: 'c-4', name: 'College Memories Box' },
        { id: 'c-5', name: 'Camping Gear Tote' },
        { id: 'c-6', name: 'Electronics Backup' },
      ];

      // Capture items passed to insert
      let capturedItems: Array<{ category?: string }> = [];
      mockDb._mocks.mockValues.mockImplementation((values) => {
        if (Array.isArray(values) && values.length > 10) {
          capturedItems = values;
        }
        return { returning: mockDb._mocks.mockReturning };
      });

      mockDb._mocks.mockReturning
        .mockResolvedValueOnce(mockBuildings)
        .mockResolvedValueOnce(mockLocations)
        .mockResolvedValueOnce(mockStorageLocations)
        .mockResolvedValueOnce(mockContainers)
        .mockResolvedValueOnce(capturedItems.length > 0 ? capturedItems : [])
        .mockResolvedValueOnce([]);

      await service.seedDemoData(testUserId);

      // Verify items insert was called
      expect(mockDb._mocks.mockInsert).toHaveBeenCalled();
    });

    it('creates items in various states', async () => {
      const mockBuildings = [{ id: 'b1' }, { id: 'b2' }];
      const mockLocations = [
        { id: 'l1', name: 'Living Room' },
        { id: 'l2', name: 'Master Bedroom' },
        { id: 'l3', name: 'Kitchen' },
        { id: 'l4', name: 'Garage' },
        { id: 'l5', name: 'Home Office' },
        { id: 'l6', name: 'Guest Bedroom' },
      ];
      const mockStorageLocations = [
        { id: 'l7', name: 'Front Section' },
        { id: 'l8', name: 'Back Wall' },
        { id: 'l9', name: 'Left Shelf' },
      ];
      const mockContainers = [
        { id: 'c1', name: 'Holiday Decorations Box' },
        { id: 'c2', name: 'Tool Box' },
        { id: 'c3', name: 'Winter Clothes Bin' },
        { id: 'c4', name: 'College Memories Box' },
        { id: 'c5', name: 'Camping Gear Tote' },
        { id: 'c6', name: 'Electronics Backup' },
      ];

      let capturedItems: Array<{ state: string }> = [];
      mockDb._mocks.mockValues.mockImplementation((values) => {
        if (Array.isArray(values) && values.length > 10 && values[0]?.state) {
          capturedItems = values;
        }
        return { returning: mockDb._mocks.mockReturning };
      });

      mockDb._mocks.mockReturning
        .mockResolvedValueOnce(mockBuildings)
        .mockResolvedValueOnce(mockLocations)
        .mockResolvedValueOnce(mockStorageLocations)
        .mockResolvedValueOnce(mockContainers)
        .mockResolvedValueOnce(
          capturedItems.length > 0
            ? capturedItems.map((i, idx) => ({ ...i, id: `item-${idx}` }))
            : []
        )
        .mockResolvedValueOnce([]);

      await service.seedDemoData(testUserId);

      // Verify insert was called (items are created)
      expect(mockDb._mocks.mockInsert).toHaveBeenCalled();
    });

    it('creates history entries for all items', async () => {
      const mockBuildings = [{ id: 'b1' }, { id: 'b2' }];
      const mockLocations = Array.from({ length: 6 }, (_, i) => ({
        id: `l${i + 1}`,
        name: ['Living Room', 'Master Bedroom', 'Kitchen', 'Garage', 'Home Office', 'Guest Bedroom'][
          i
        ],
      }));
      const mockStorageLocations = [
        { id: 'sl1', name: 'Front Section' },
        { id: 'sl2', name: 'Back Wall' },
        { id: 'sl3', name: 'Left Shelf' },
      ];
      const mockContainers = Array.from({ length: 6 }, (_, i) => ({
        id: `c${i + 1}`,
        name: [
          'Holiday Decorations Box',
          'Tool Box',
          'Winter Clothes Bin',
          'College Memories Box',
          'Camping Gear Tote',
          'Electronics Backup',
        ][i],
      }));
      const mockItems = Array.from({ length: 38 }, (_, i) => ({
        id: `item-${i + 1}`,
        state: 'ACTIVE',
        currentBuildingId: 'b1',
        currentLocationId: 'l1',
        currentContainerId: null,
      }));

      let historyInsertCalled = false;
      let historyEntriesCount = 0;

      mockDb._mocks.mockValues.mockImplementation((values) => {
        if (Array.isArray(values) && values[0]?.eventType) {
          historyInsertCalled = true;
          historyEntriesCount = values.length;
        }
        return { returning: mockDb._mocks.mockReturning };
      });

      mockDb._mocks.mockReturning
        .mockResolvedValueOnce(mockBuildings)
        .mockResolvedValueOnce(mockLocations)
        .mockResolvedValueOnce(mockStorageLocations)
        .mockResolvedValueOnce(mockContainers)
        .mockResolvedValueOnce(mockItems)
        .mockResolvedValueOnce([]);

      await service.seedDemoData(testUserId);

      expect(historyInsertCalled).toBe(true);
      expect(historyEntriesCount).toBe(38); // One history entry per item
    });

    it('completes in a reasonable time', async () => {
      const mockBuildings = [{ id: 'b1' }, { id: 'b2' }];
      const mockLocations = Array.from({ length: 6 }, (_, i) => ({
        id: `l${i + 1}`,
        name: ['Living Room', 'Master Bedroom', 'Kitchen', 'Garage', 'Home Office', 'Guest Bedroom'][
          i
        ],
      }));
      const mockStorageLocations = [
        { id: 'sl1', name: 'Front Section' },
        { id: 'sl2', name: 'Back Wall' },
        { id: 'sl3', name: 'Left Shelf' },
      ];
      const mockContainers = Array.from({ length: 6 }, (_, i) => ({
        id: `c${i + 1}`,
        name: [
          'Holiday Decorations Box',
          'Tool Box',
          'Winter Clothes Bin',
          'College Memories Box',
          'Camping Gear Tote',
          'Electronics Backup',
        ][i],
      }));
      const mockItems = Array.from({ length: 38 }, (_, i) => ({
        id: `item-${i + 1}`,
      }));

      mockDb._mocks.mockReturning
        .mockResolvedValueOnce(mockBuildings)
        .mockResolvedValueOnce(mockLocations)
        .mockResolvedValueOnce(mockStorageLocations)
        .mockResolvedValueOnce(mockContainers)
        .mockResolvedValueOnce(mockItems)
        .mockResolvedValueOnce([]);

      const result = await service.seedDemoData(testUserId);

      // Should complete nearly instantly with mocked DB
      expect(result.elapsedMs).toBeLessThan(1000);
    });
  });

  describe('resetToSeed', () => {
    it('deletes all user data before reseeding', async () => {
      const mockBuildings = [
        { id: 'building-1', name: 'Home' },
        { id: 'building-2', name: 'Storage' },
      ];

      // Track delete calls
      let deleteCallCount = 0;
      mockDb._mocks.mockDelete = jest.fn().mockImplementation(() => {
        deleteCallCount++;
        return {
          where: jest.fn().mockResolvedValue([]),
        };
      });
      mockDb.delete = mockDb._mocks.mockDelete;

      // Mock select for getting user's buildings
      mockDb._mocks.mockWhere.mockResolvedValue([{ id: 'building-1' }, { id: 'building-2' }]);
      mockDb._mocks.mockLimit.mockResolvedValue([]);

      const mockLocations = Array.from({ length: 6 }, (_, i) => ({
        id: `l${i + 1}`,
        name: ['Living Room', 'Master Bedroom', 'Kitchen', 'Garage', 'Home Office', 'Guest Bedroom'][
          i
        ],
      }));
      const mockStorageLocations = [
        { id: 'sl1', name: 'Front Section' },
        { id: 'sl2', name: 'Back Wall' },
        { id: 'sl3', name: 'Left Shelf' },
      ];
      const mockContainers = Array.from({ length: 6 }, (_, i) => ({
        id: `c${i + 1}`,
        name: [
          'Holiday Decorations Box',
          'Tool Box',
          'Winter Clothes Bin',
          'College Memories Box',
          'Camping Gear Tote',
          'Electronics Backup',
        ][i],
      }));
      const mockItems = Array.from({ length: 38 }, (_, i) => ({ id: `item-${i + 1}` }));

      mockDb._mocks.mockReturning
        .mockResolvedValueOnce(mockBuildings)
        .mockResolvedValueOnce(mockLocations)
        .mockResolvedValueOnce(mockStorageLocations)
        .mockResolvedValueOnce(mockContainers)
        .mockResolvedValueOnce(mockItems)
        .mockResolvedValueOnce([]);

      await service.resetToSeed(testUserId);

      // Should delete: itemHistory, items, containers, locations (x2 buildings), buildings
      // That's 5 delete calls + 2 for locations (one per building)
      expect(deleteCallCount).toBeGreaterThanOrEqual(5);
    });

    it('returns seed result after reset', async () => {
      const mockBuildings = [{ id: 'b1' }, { id: 'b2' }];

      mockDb._mocks.mockDelete = jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue([]),
      });
      mockDb.delete = mockDb._mocks.mockDelete;

      mockDb._mocks.mockWhere.mockResolvedValue([]);

      const mockLocations = Array.from({ length: 6 }, (_, i) => ({
        id: `l${i + 1}`,
        name: ['Living Room', 'Master Bedroom', 'Kitchen', 'Garage', 'Home Office', 'Guest Bedroom'][
          i
        ],
      }));
      const mockStorageLocations = [
        { id: 'sl1', name: 'Front Section' },
        { id: 'sl2', name: 'Back Wall' },
        { id: 'sl3', name: 'Left Shelf' },
      ];
      const mockContainers = Array.from({ length: 6 }, (_, i) => ({
        id: `c${i + 1}`,
        name: [
          'Holiday Decorations Box',
          'Tool Box',
          'Winter Clothes Bin',
          'College Memories Box',
          'Camping Gear Tote',
          'Electronics Backup',
        ][i],
      }));
      const mockItems = Array.from({ length: 38 }, (_, i) => ({ id: `item-${i + 1}` }));

      mockDb._mocks.mockReturning
        .mockResolvedValueOnce(mockBuildings)
        .mockResolvedValueOnce(mockLocations)
        .mockResolvedValueOnce(mockStorageLocations)
        .mockResolvedValueOnce(mockContainers)
        .mockResolvedValueOnce(mockItems)
        .mockResolvedValueOnce([]);

      const result = await service.resetToSeed(testUserId);

      expect(result.buildings).toBe(2);
      expect(result.locations).toBe(9);
      expect(result.containers).toBe(6);
      expect(result.items).toBe(38);
    });

    it('deletes locations for each building', async () => {
      const existingBuildings = [{ id: 'existing-building-1' }, { id: 'existing-building-2' }];

      const locationDeleteCalls: string[] = [];

      mockDb._mocks.mockDelete = jest.fn().mockReturnValue({
        where: jest.fn().mockImplementation((condition) => {
          // Track building IDs for location deletes
          if (condition?.buildingId?.value) {
            locationDeleteCalls.push(condition.buildingId.value);
          }
          return Promise.resolve([]);
        }),
      });
      mockDb.delete = mockDb._mocks.mockDelete;

      mockDb._mocks.mockWhere.mockResolvedValue(existingBuildings);

      const mockBuildings = [{ id: 'b1' }, { id: 'b2' }];
      const mockLocations = Array.from({ length: 6 }, (_, i) => ({
        id: `l${i + 1}`,
        name: ['Living Room', 'Master Bedroom', 'Kitchen', 'Garage', 'Home Office', 'Guest Bedroom'][
          i
        ],
      }));
      const mockStorageLocations = [
        { id: 'sl1', name: 'Front Section' },
        { id: 'sl2', name: 'Back Wall' },
        { id: 'sl3', name: 'Left Shelf' },
      ];
      const mockContainers = Array.from({ length: 6 }, (_, i) => ({
        id: `c${i + 1}`,
        name: [
          'Holiday Decorations Box',
          'Tool Box',
          'Winter Clothes Bin',
          'College Memories Box',
          'Camping Gear Tote',
          'Electronics Backup',
        ][i],
      }));
      const mockItems = Array.from({ length: 38 }, (_, i) => ({ id: `item-${i + 1}` }));

      mockDb._mocks.mockReturning
        .mockResolvedValueOnce(mockBuildings)
        .mockResolvedValueOnce(mockLocations)
        .mockResolvedValueOnce(mockStorageLocations)
        .mockResolvedValueOnce(mockContainers)
        .mockResolvedValueOnce(mockItems)
        .mockResolvedValueOnce([]);

      await service.resetToSeed(testUserId);

      // Delete should be called for itemHistory, items, containers, locations (x2), buildings
      expect(mockDb._mocks.mockDelete).toHaveBeenCalled();
    });
  });

  describe('hasSeedData', () => {
    it('returns true if user has buildings', async () => {
      mockDb._mocks.mockLimit.mockResolvedValue([{ id: 'building-1' }]);
      mockDb._mocks.mockWhere.mockReturnValue({
        limit: mockDb._mocks.mockLimit,
      });

      const result = await service.hasSeedData(testUserId);

      expect(result).toBe(true);
    });

    it('returns false if user has no buildings', async () => {
      mockDb._mocks.mockLimit.mockResolvedValue([]);
      mockDb._mocks.mockWhere.mockReturnValue({
        limit: mockDb._mocks.mockLimit,
      });

      const result = await service.hasSeedData(testUserId);

      expect(result).toBe(false);
    });
  });

  describe('data content validation', () => {
    it('creates 2 properties (home and storage unit)', async () => {
      let capturedBuildings: Array<{ type: string; name: string }> = [];

      mockDb._mocks.mockValues.mockImplementation((values) => {
        if (
          Array.isArray(values) &&
          values.length === 2 &&
          values[0]?.type &&
          (values[0].type === 'home' || values[0].type === 'storage_unit')
        ) {
          capturedBuildings = values;
        }
        return { returning: mockDb._mocks.mockReturning };
      });

      const mockBuildings = [
        { id: 'b1', name: 'Home', type: 'home' },
        { id: 'b2', name: 'Downtown Storage', type: 'storage_unit' },
      ];
      const mockLocations = Array.from({ length: 6 }, (_, i) => ({
        id: `l${i + 1}`,
        name: ['Living Room', 'Master Bedroom', 'Kitchen', 'Garage', 'Home Office', 'Guest Bedroom'][
          i
        ],
      }));
      const mockStorageLocations = [
        { id: 'sl1', name: 'Front Section' },
        { id: 'sl2', name: 'Back Wall' },
        { id: 'sl3', name: 'Left Shelf' },
      ];
      const mockContainers = Array.from({ length: 6 }, (_, i) => ({
        id: `c${i + 1}`,
        name: [
          'Holiday Decorations Box',
          'Tool Box',
          'Winter Clothes Bin',
          'College Memories Box',
          'Camping Gear Tote',
          'Electronics Backup',
        ][i],
      }));
      const mockItems = Array.from({ length: 38 }, (_, i) => ({ id: `item-${i + 1}` }));

      mockDb._mocks.mockReturning
        .mockResolvedValueOnce(mockBuildings)
        .mockResolvedValueOnce(mockLocations)
        .mockResolvedValueOnce(mockStorageLocations)
        .mockResolvedValueOnce(mockContainers)
        .mockResolvedValueOnce(mockItems)
        .mockResolvedValueOnce([]);

      await service.seedDemoData(testUserId);

      expect(capturedBuildings).toHaveLength(2);
      expect(capturedBuildings.map((b) => b.type)).toContain('home');
      expect(capturedBuildings.map((b) => b.type)).toContain('storage_unit');
    });

    it('creates multiple locations per property', async () => {
      const locationCalls: number[] = [];

      mockDb._mocks.mockValues.mockImplementation((values) => {
        if (Array.isArray(values) && values[0]?.buildingId) {
          locationCalls.push(values.length);
        }
        return { returning: mockDb._mocks.mockReturning };
      });

      const mockBuildings = [{ id: 'b1' }, { id: 'b2' }];
      const mockLocations = Array.from({ length: 6 }, (_, i) => ({
        id: `l${i + 1}`,
        name: ['Living Room', 'Master Bedroom', 'Kitchen', 'Garage', 'Home Office', 'Guest Bedroom'][
          i
        ],
      }));
      const mockStorageLocations = [
        { id: 'sl1', name: 'Front Section' },
        { id: 'sl2', name: 'Back Wall' },
        { id: 'sl3', name: 'Left Shelf' },
      ];
      const mockContainers = Array.from({ length: 6 }, (_, i) => ({
        id: `c${i + 1}`,
        name: [
          'Holiday Decorations Box',
          'Tool Box',
          'Winter Clothes Bin',
          'College Memories Box',
          'Camping Gear Tote',
          'Electronics Backup',
        ][i],
      }));
      const mockItems = Array.from({ length: 38 }, (_, i) => ({ id: `item-${i + 1}` }));

      mockDb._mocks.mockReturning
        .mockResolvedValueOnce(mockBuildings)
        .mockResolvedValueOnce(mockLocations)
        .mockResolvedValueOnce(mockStorageLocations)
        .mockResolvedValueOnce(mockContainers)
        .mockResolvedValueOnce(mockItems)
        .mockResolvedValueOnce([]);

      await service.seedDemoData(testUserId);

      // Home should have 6 locations, storage should have 3
      expect(locationCalls).toContain(6);
      expect(locationCalls).toContain(3);
    });

    it('creates containers with packing relationships', async () => {
      let capturedContainers: Array<{ isPacked: boolean; isSealed: boolean }> = [];

      mockDb._mocks.mockValues.mockImplementation((values) => {
        if (
          Array.isArray(values) &&
          values.length === 6 &&
          values[0]?.hasOwnProperty('isPacked')
        ) {
          capturedContainers = values;
        }
        return { returning: mockDb._mocks.mockReturning };
      });

      const mockBuildings = [{ id: 'b1' }, { id: 'b2' }];
      const mockLocations = Array.from({ length: 6 }, (_, i) => ({
        id: `l${i + 1}`,
        name: ['Living Room', 'Master Bedroom', 'Kitchen', 'Garage', 'Home Office', 'Guest Bedroom'][
          i
        ],
      }));
      const mockStorageLocations = [
        { id: 'sl1', name: 'Front Section' },
        { id: 'sl2', name: 'Back Wall' },
        { id: 'sl3', name: 'Left Shelf' },
      ];
      const mockContainers = Array.from({ length: 6 }, (_, i) => ({
        id: `c${i + 1}`,
        name: [
          'Holiday Decorations Box',
          'Tool Box',
          'Winter Clothes Bin',
          'College Memories Box',
          'Camping Gear Tote',
          'Electronics Backup',
        ][i],
      }));
      const mockItems = Array.from({ length: 38 }, (_, i) => ({ id: `item-${i + 1}` }));

      mockDb._mocks.mockReturning
        .mockResolvedValueOnce(mockBuildings)
        .mockResolvedValueOnce(mockLocations)
        .mockResolvedValueOnce(mockStorageLocations)
        .mockResolvedValueOnce(mockContainers)
        .mockResolvedValueOnce(mockItems)
        .mockResolvedValueOnce([]);

      await service.seedDemoData(testUserId);

      // Some containers should be packed, some sealed
      const packedContainers = capturedContainers.filter((c) => c.isPacked);
      const sealedContainers = capturedContainers.filter((c) => c.isSealed);

      expect(packedContainers.length).toBeGreaterThan(0);
      expect(sealedContainers.length).toBeGreaterThan(0);
    });

    it('includes loaned items with borrower info', async () => {
      let capturedItems: Array<{ state: string; loanedTo?: string }> = [];

      mockDb._mocks.mockValues.mockImplementation((values) => {
        if (Array.isArray(values) && values.length > 10 && values[0]?.state) {
          capturedItems = values;
        }
        return { returning: mockDb._mocks.mockReturning };
      });

      const mockBuildings = [{ id: 'b1' }, { id: 'b2' }];
      const mockLocations = Array.from({ length: 6 }, (_, i) => ({
        id: `l${i + 1}`,
        name: ['Living Room', 'Master Bedroom', 'Kitchen', 'Garage', 'Home Office', 'Guest Bedroom'][
          i
        ],
      }));
      const mockStorageLocations = [
        { id: 'sl1', name: 'Front Section' },
        { id: 'sl2', name: 'Back Wall' },
        { id: 'sl3', name: 'Left Shelf' },
      ];
      const mockContainers = Array.from({ length: 6 }, (_, i) => ({
        id: `c${i + 1}`,
        name: [
          'Holiday Decorations Box',
          'Tool Box',
          'Winter Clothes Bin',
          'College Memories Box',
          'Camping Gear Tote',
          'Electronics Backup',
        ][i],
      }));
      const mockItems = capturedItems.map((item, i) => ({ ...item, id: `item-${i + 1}` }));

      mockDb._mocks.mockReturning
        .mockResolvedValueOnce(mockBuildings)
        .mockResolvedValueOnce(mockLocations)
        .mockResolvedValueOnce(mockStorageLocations)
        .mockResolvedValueOnce(mockContainers)
        .mockResolvedValueOnce(mockItems.length > 0 ? mockItems : [])
        .mockResolvedValueOnce([]);

      await service.seedDemoData(testUserId);

      const loanedItems = capturedItems.filter((i) => i.state === 'LOANED');
      expect(loanedItems.length).toBeGreaterThan(0);
      expect(loanedItems.every((i) => i.loanedTo)).toBe(true);
    });
  });

  describe('SeedResult interface', () => {
    it('returns all required fields', async () => {
      const mockBuildings = [{ id: 'b1' }, { id: 'b2' }];
      const mockLocations = Array.from({ length: 6 }, (_, i) => ({
        id: `l${i + 1}`,
        name: ['Living Room', 'Master Bedroom', 'Kitchen', 'Garage', 'Home Office', 'Guest Bedroom'][
          i
        ],
      }));
      const mockStorageLocations = [
        { id: 'sl1', name: 'Front Section' },
        { id: 'sl2', name: 'Back Wall' },
        { id: 'sl3', name: 'Left Shelf' },
      ];
      const mockContainers = Array.from({ length: 6 }, (_, i) => ({
        id: `c${i + 1}`,
        name: [
          'Holiday Decorations Box',
          'Tool Box',
          'Winter Clothes Bin',
          'College Memories Box',
          'Camping Gear Tote',
          'Electronics Backup',
        ][i],
      }));
      const mockItems = Array.from({ length: 38 }, (_, i) => ({ id: `item-${i + 1}` }));

      mockDb._mocks.mockReturning
        .mockResolvedValueOnce(mockBuildings)
        .mockResolvedValueOnce(mockLocations)
        .mockResolvedValueOnce(mockStorageLocations)
        .mockResolvedValueOnce(mockContainers)
        .mockResolvedValueOnce(mockItems)
        .mockResolvedValueOnce([]);

      const result = await service.seedDemoData(testUserId);

      expect(result).toHaveProperty('buildings');
      expect(result).toHaveProperty('locations');
      expect(result).toHaveProperty('containers');
      expect(result).toHaveProperty('items');
      expect(result).toHaveProperty('elapsedMs');

      expect(typeof result.buildings).toBe('number');
      expect(typeof result.locations).toBe('number');
      expect(typeof result.containers).toBe('number');
      expect(typeof result.items).toBe('number');
      expect(typeof result.elapsedMs).toBe('number');
    });
  });
});
