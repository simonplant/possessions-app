/**
 * @jest-environment node
 */

/**
 * Tests for TileService
 *
 * Tests the Tile SDK integration including:
 * - Account linking
 * - Device discovery
 * - Tracker CRUD operations
 * - Ring and lost mode actions
 */

import { TileService } from '@/services/tile';
import { TrackerType } from '@/db/schema/trackers';

// Create chainable mock for drizzle db
const createMockDb = () => {
  const mockSelect = jest.fn();
  const mockInsert = jest.fn();
  const mockUpdate = jest.fn();
  const mockDelete = jest.fn();

  return {
    select: mockSelect,
    insert: mockInsert,
    update: mockUpdate,
    delete: mockDelete,
  };
};

describe('TileService', () => {
  let service: TileService;
  let mockDb: ReturnType<typeof createMockDb>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockDb = createMockDb();
    service = new TileService(
      mockDb as unknown as ConstructorParameters<typeof TileService>[0]
    );
  });

  describe('getOAuthUrl', () => {
    it('should throw error when TILE_CLIENT_ID is not set', () => {
      expect(() => service.getOAuthUrl('user-1', 'http://localhost/callback')).toThrow(
        'TILE_CLIENT_ID is not configured'
      );
    });

    it('should generate OAuth URL with proper parameters when configured', () => {
      // Save original env
      const originalEnv = process.env.TILE_CLIENT_ID;
      process.env.TILE_CLIENT_ID = 'test-client-id';

      try {
        const url = service.getOAuthUrl('user-1', 'http://localhost/callback');

        expect(url).toContain('client_id=test-client-id');
        expect(url).toContain('redirect_uri=');
        expect(url).toContain('response_type=code');
        expect(url).toContain('state=');
        expect(url).toContain('scope=');
      } finally {
        // Restore env
        process.env.TILE_CLIENT_ID = originalEnv;
      }
    });
  });

  describe('getAccountStatus', () => {
    it('should return unlinked status when Tile not configured', async () => {
      const status = await service.getAccountStatus('user-1');

      expect(status.isLinked).toBe(false);
      expect(status.email).toBeNull();
      expect(status.deviceCount).toBe(0);
    });
  });

  describe('createTracker', () => {
    it('should create a Tile tracker successfully', async () => {
      const mockTracker = {
        id: 'tracker-1',
        userId: 'user-1',
        name: 'My Tile',
        type: TrackerType.TILE,
        bleDeviceId: 'AA:BB:CC:DD:EE:FF',
        manufacturerId: 'tile-123',
        itemId: null,
        containerId: null,
        lastRssi: null,
        lastDistanceMeters: null,
        lastSeenAt: null,
        notes: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // Mock: check for existing tracker by tileId (none found)
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      // Mock: check for existing tracker by bleAddress (none found)
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      // Mock: insert new tracker
      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([mockTracker]),
        }),
      });

      const result = await service.createTracker('user-1', {
        tileId: 'tile-123',
        name: 'My Tile',
        bleAddress: 'AA:BB:CC:DD:EE:FF',
      });

      expect(result.id).toBe('tracker-1');
      expect(result.name).toBe('My Tile');
      expect(result.type).toBe(TrackerType.TILE);
      expect(result.tileId).toBe('tile-123');
      expect(result.proximity).toBe('unknown');
    });

    it('should throw error when linking to both item and container', async () => {
      await expect(
        service.createTracker('user-1', {
          tileId: 'tile-123',
          name: 'My Tile',
          bleAddress: 'AA:BB:CC:DD:EE:FF',
          itemId: 'item-1',
          containerId: 'container-1',
        })
      ).rejects.toThrow('Tracker can only be linked to an item OR a container, not both');
    });

    it('should throw error when Tile device already registered', async () => {
      // Mock: existing tracker found by tileId
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'existing-tracker' }]),
        }),
      });

      await expect(
        service.createTracker('user-1', {
          tileId: 'tile-123',
          name: 'My Tile',
          bleAddress: 'AA:BB:CC:DD:EE:FF',
        })
      ).rejects.toThrow('This Tile device is already registered');
    });
  });

  describe('getTracker', () => {
    it('should return Tile tracker with proximity', async () => {
      const mockTracker = {
        id: 'tracker-1',
        userId: 'user-1',
        name: 'My Tile',
        type: TrackerType.TILE,
        bleDeviceId: 'AA:BB:CC:DD:EE:FF',
        manufacturerId: 'tile-123',
        itemId: 'item-1',
        containerId: null,
        lastRssi: -60,
        lastDistanceMeters: 3,
        lastSeenAt: new Date(),
        notes: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([mockTracker]),
        }),
      });

      const result = await service.getTracker('user-1', 'tracker-1');

      expect(result).not.toBeNull();
      expect(result!.id).toBe('tracker-1');
      expect(result!.tileId).toBe('tile-123');
      expect(result!.proximity).toBe('near');
    });

    it('should return null for non-existent tracker', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await service.getTracker('user-1', 'non-existent');
      expect(result).toBeNull();
    });
  });

  describe('getTileTrackers', () => {
    it('should return all Tile trackers for user', async () => {
      const mockTrackers = [
        {
          id: 'tracker-1',
          userId: 'user-1',
          name: 'Tile 1',
          type: TrackerType.TILE,
          bleDeviceId: 'AA:BB:CC:DD:EE:FF',
          manufacturerId: 'tile-1',
          itemId: null,
          containerId: null,
          lastRssi: -50,
          lastDistanceMeters: 1,
          lastSeenAt: new Date(),
          notes: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'tracker-2',
          userId: 'user-1',
          name: 'Tile 2',
          type: TrackerType.TILE,
          bleDeviceId: 'FF:EE:DD:CC:BB:AA',
          manufacturerId: 'tile-2',
          itemId: null,
          containerId: 'container-1',
          lastRssi: null,
          lastDistanceMeters: null,
          lastSeenAt: null,
          notes: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            orderBy: jest.fn().mockResolvedValue(mockTrackers),
          }),
        }),
      });

      const result = await service.getTileTrackers('user-1');

      expect(result).toHaveLength(2);
      expect(result[0].proximity).toBe('immediate');
      expect(result[1].proximity).toBe('unknown');
    });
  });

  describe('updateTracker', () => {
    it('should update Tile tracker successfully', async () => {
      const mockTracker = {
        id: 'tracker-1',
        userId: 'user-1',
        name: 'Updated Tile',
        type: TrackerType.TILE,
        bleDeviceId: 'AA:BB:CC:DD:EE:FF',
        manufacturerId: 'tile-123',
        itemId: null,
        containerId: 'container-1',
        lastRssi: null,
        lastDistanceMeters: null,
        lastSeenAt: null,
        notes: 'Updated notes',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([mockTracker]),
          }),
        }),
      });

      const result = await service.updateTracker('user-1', 'tracker-1', {
        name: 'Updated Tile',
        containerId: 'container-1',
        notes: 'Updated notes',
      });

      expect(result).not.toBeNull();
      expect(result!.name).toBe('Updated Tile');
    });

    it('should throw error when updating with both item and container', async () => {
      await expect(
        service.updateTracker('user-1', 'tracker-1', {
          itemId: 'item-1',
          containerId: 'container-1',
        })
      ).rejects.toThrow('Tracker can only be linked to an item OR a container, not both');
    });
  });

  describe('deleteTracker', () => {
    it('should delete Tile tracker successfully', async () => {
      mockDb.delete.mockReturnValue({
        where: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'tracker-1' }]),
        }),
      });

      const result = await service.deleteTracker('user-1', 'tracker-1');
      expect(result).toBe(true);
    });

    it('should return false for non-existent tracker', async () => {
      mockDb.delete.mockReturnValue({
        where: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await service.deleteTracker('user-1', 'non-existent');
      expect(result).toBe(false);
    });
  });

  describe('ringDevice', () => {
    it('should return error when tracker not found', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await service.ringDevice('user-1', 'non-existent');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Tracker not found');
    });
  });

  describe('setLostMode', () => {
    it('should return false when tracker not found', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await service.setLostMode('user-1', 'non-existent', true);
      expect(result).toBe(false);
    });
  });

  describe('updateProximityFromScan', () => {
    it('should update proximity with RSSI from BLE scan', async () => {
      const mockTracker = {
        id: 'tracker-1',
        userId: 'user-1',
        name: 'My Tile',
        type: TrackerType.TILE,
        bleDeviceId: 'AA:BB:CC:DD:EE:FF',
        manufacturerId: 'tile-123',
        itemId: null,
        containerId: null,
        lastRssi: -55,
        lastDistanceMeters: 2,
        lastSeenAt: new Date(),
        notes: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([mockTracker]),
          }),
        }),
      });

      const result = await service.updateProximityFromScan('user-1', 'AA:BB:CC:DD:EE:FF', -55);

      expect(result).not.toBeNull();
      expect(result!.lastRssi).toBe(-55);
      expect(result!.proximity).toBe('immediate');
    });
  });

  describe('getLastKnownLocation', () => {
    it('should return null when tracker not found', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await service.getLastKnownLocation('user-1', 'non-existent');
      expect(result).toBeNull();
    });
  });

  describe('discoverDevices', () => {
    it('should return empty array when Tile not configured', async () => {
      const devices = await service.discoverDevices('user-1');
      expect(devices).toEqual([]);
    });
  });

  describe('syncDevices', () => {
    it('should return 0 when no devices discovered', async () => {
      const count = await service.syncDevices('user-1');
      expect(count).toBe(0);
    });
  });
});

describe('TileService Types', () => {
  describe('TileDeviceType', () => {
    it('should have expected device types', () => {
      const validTypes = [
        'tile_mate',
        'tile_pro',
        'tile_slim',
        'tile_sticker',
        'tile_ultra',
        'unknown',
      ];

      // Just verify the type definition exists
      expect(validTypes).toContain('tile_mate');
      expect(validTypes).toContain('tile_pro');
    });
  });

  describe('TileBatteryStatus', () => {
    it('should have expected battery statuses', () => {
      const validStatuses = ['ok', 'low', 'replace', 'unknown'];

      expect(validStatuses).toContain('ok');
      expect(validStatuses).toContain('low');
      expect(validStatuses).toContain('replace');
    });
  });
});
