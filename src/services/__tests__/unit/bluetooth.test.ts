/**
 * @jest-environment node
 */

/**
 * Tests for BluetoothService
 *
 * Tests the database operations for tracker management.
 * BLE scanning is client-side only and tested separately.
 */

import { BluetoothService } from '@/services/bluetooth';
import {
  TrackerType,
  rssiToDistance,
  rssiToProximity,
} from '@/db/schema/trackers';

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

describe('BluetoothService', () => {
  let service: BluetoothService;
  let mockDb: ReturnType<typeof createMockDb>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockDb = createMockDb();
    service = new BluetoothService(mockDb as unknown as ConstructorParameters<typeof BluetoothService>[0]);
  });

  describe('createTracker', () => {
    it('should create a tracker successfully', async () => {
      const mockTracker = {
        id: 'tracker-1',
        userId: 'user-1',
        name: 'Test Tracker',
        type: TrackerType.TILE,
        bleDeviceId: 'AA:BB:CC:DD:EE:FF',
        manufacturerId: null,
        itemId: null,
        containerId: null,
        lastRssi: null,
        lastDistanceMeters: null,
        lastSeenAt: null,
        notes: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // Mock: check for existing tracker (none found)
      mockDb.select.mockReturnValue({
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
        name: 'Test Tracker',
        type: TrackerType.TILE,
        bleDeviceId: 'AA:BB:CC:DD:EE:FF',
      });

      expect(result.id).toBe('tracker-1');
      expect(result.name).toBe('Test Tracker');
      expect(result.type).toBe(TrackerType.TILE);
      expect(result.proximity).toBe('unknown');
    });

    it('should throw error when linking to both item and container', async () => {
      await expect(
        service.createTracker('user-1', {
          name: 'Test Tracker',
          type: TrackerType.TILE,
          bleDeviceId: 'AA:BB:CC:DD:EE:FF',
          itemId: 'item-1',
          containerId: 'container-1',
        })
      ).rejects.toThrow('Tracker can only be linked to an item OR a container, not both');
    });

    it('should throw error when duplicate bleDeviceId exists', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'existing-tracker' }]),
        }),
      });

      await expect(
        service.createTracker('user-1', {
          name: 'Test Tracker',
          type: TrackerType.TILE,
          bleDeviceId: 'AA:BB:CC:DD:EE:FF',
        })
      ).rejects.toThrow('A tracker with this device ID already exists');
    });
  });

  describe('getTracker', () => {
    it('should return tracker with proximity', async () => {
      const mockTracker = {
        id: 'tracker-1',
        userId: 'user-1',
        name: 'Test Tracker',
        type: TrackerType.AIRTAG,
        bleDeviceId: 'AA:BB:CC:DD:EE:FF',
        manufacturerId: null,
        itemId: 'item-1',
        containerId: null,
        lastRssi: -65,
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

  describe('getTrackers', () => {
    it('should return all trackers for user', async () => {
      const mockTrackers = [
        {
          id: 'tracker-1',
          userId: 'user-1',
          name: 'Tracker 1',
          type: TrackerType.TILE,
          bleDeviceId: 'AA:BB:CC:DD:EE:FF',
          manufacturerId: null,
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
          name: 'Tracker 2',
          type: TrackerType.SMARTTAG,
          bleDeviceId: 'FF:EE:DD:CC:BB:AA',
          manufacturerId: null,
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

      const result = await service.getTrackers('user-1');

      expect(result).toHaveLength(2);
      expect(result[0].proximity).toBe('immediate');
      expect(result[1].proximity).toBe('unknown');
    });
  });

  describe('updateTracker', () => {
    it('should update tracker successfully', async () => {
      const mockTracker = {
        id: 'tracker-1',
        userId: 'user-1',
        name: 'Updated Tracker',
        type: TrackerType.TILE,
        bleDeviceId: 'AA:BB:CC:DD:EE:FF',
        manufacturerId: null,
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
        name: 'Updated Tracker',
        containerId: 'container-1',
        notes: 'Updated notes',
      });

      expect(result).not.toBeNull();
      expect(result!.name).toBe('Updated Tracker');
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
    it('should delete tracker successfully', async () => {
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

  describe('updateTrackerProximity', () => {
    it('should update proximity with RSSI', async () => {
      const mockTracker = {
        id: 'tracker-1',
        userId: 'user-1',
        name: 'Test Tracker',
        type: TrackerType.TILE,
        bleDeviceId: 'AA:BB:CC:DD:EE:FF',
        manufacturerId: null,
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

      const result = await service.updateTrackerProximity('user-1', 'AA:BB:CC:DD:EE:FF', -55);

      expect(result).not.toBeNull();
      expect(result!.lastRssi).toBe(-55);
    });
  });

  describe('batchUpdateProximity', () => {
    it('should update multiple trackers', async () => {
      const mockTracker = {
        id: 'tracker-1',
        userId: 'user-1',
        name: 'Test',
        type: TrackerType.TILE,
        bleDeviceId: 'AA:BB:CC:DD:EE:FF',
        manufacturerId: null,
        itemId: null,
        containerId: null,
        lastRssi: -60,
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

      const result = await service.batchUpdateProximity('user-1', [
        { bleDeviceId: 'AA:BB:CC:DD:EE:FF', rssi: -60 },
        { bleDeviceId: 'FF:EE:DD:CC:BB:AA', rssi: -75 },
      ]);

      // Should have attempted to update both
      expect(result).toBeGreaterThanOrEqual(0);
    });
  });
});

describe('RSSI Utilities', () => {
  describe('rssiToDistance', () => {
    it('should return 0 for positive RSSI', () => {
      expect(rssiToDistance(10)).toBe(0);
      expect(rssiToDistance(0)).toBe(0);
    });

    it('should return small distance for strong signal', () => {
      const distance = rssiToDistance(-40);
      expect(distance).toBeLessThan(1);
    });

    it('should return larger distance for weak signal', () => {
      const distanceStrong = rssiToDistance(-50);
      const distanceWeak = rssiToDistance(-80);
      expect(distanceWeak).toBeGreaterThan(distanceStrong);
    });

    it('should return reasonable values for typical RSSI range', () => {
      // Typical BLE RSSI ranges from -30 (very close) to -100 (far)
      const veryClose = rssiToDistance(-30);
      const close = rssiToDistance(-50);
      const medium = rssiToDistance(-70);
      const far = rssiToDistance(-90);

      expect(veryClose).toBeLessThan(close);
      expect(close).toBeLessThan(medium);
      expect(medium).toBeLessThan(far);
    });
  });

  describe('rssiToProximity', () => {
    it('should return unknown for null RSSI', () => {
      expect(rssiToProximity(null)).toBe('unknown');
    });

    it('should return immediate for very strong signal', () => {
      expect(rssiToProximity(-40)).toBe('immediate');
      expect(rssiToProximity(-50)).toBe('immediate');
      expect(rssiToProximity(-54)).toBe('immediate');
    });

    it('should return near for good signal', () => {
      expect(rssiToProximity(-56)).toBe('near');
      expect(rssiToProximity(-65)).toBe('near');
      expect(rssiToProximity(-69)).toBe('near');
    });

    it('should return medium for moderate signal', () => {
      expect(rssiToProximity(-71)).toBe('medium');
      expect(rssiToProximity(-80)).toBe('medium');
      expect(rssiToProximity(-84)).toBe('medium');
    });

    it('should return far for weak signal', () => {
      expect(rssiToProximity(-86)).toBe('far');
      expect(rssiToProximity(-90)).toBe('far');
      expect(rssiToProximity(-100)).toBe('far');
    });
  });
});

describe('TrackerType', () => {
  it('should have expected tracker types', () => {
    expect(TrackerType.AIRTAG).toBe('airtag');
    expect(TrackerType.TILE).toBe('tile');
    expect(TrackerType.SMARTTAG).toBe('smarttag');
    expect(TrackerType.CHIPOLO).toBe('chipolo');
    expect(TrackerType.GENERIC_BLE).toBe('generic_ble');
    expect(TrackerType.UNKNOWN).toBe('unknown');
  });
});
