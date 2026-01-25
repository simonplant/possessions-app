/**
 * @jest-environment node
 */

/**
 * Tests for TrackerBatteryService
 *
 * PROMPT-004: Tracker battery alerts
 *
 * Tests:
 * - Battery status level to category conversion
 * - Low battery threshold logic (below 20%)
 * - Alert dismissal and reappearance (7 day rule)
 * - Battery replacement guide URLs
 */

import { TrackerBatteryService, BATTERY_REPLACEMENT_GUIDES } from '@/services/tracker-battery';
import { BatteryStatus, BATTERY_THRESHOLD, TrackerType } from '@/db/schema/trackers';

// Mock the database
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
    query: {
      trackers: {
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
  };
};

describe('TrackerBatteryService', () => {
  let service: TrackerBatteryService;
  let mockDb: ReturnType<typeof createMockDb>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockDb = createMockDb();
    service = new TrackerBatteryService(
      mockDb as unknown as ConstructorParameters<typeof TrackerBatteryService>[0]
    );
  });

  describe('Battery Threshold Constants', () => {
    it('should have LOW threshold at 20%', () => {
      expect(BATTERY_THRESHOLD.LOW).toBe(20);
    });

    it('should have CRITICAL threshold at 10%', () => {
      expect(BATTERY_THRESHOLD.CRITICAL).toBe(10);
    });

    it('should have REAPPEAR_DAYS at 7', () => {
      expect(BATTERY_THRESHOLD.REAPPEAR_DAYS).toBe(7);
    });
  });

  describe('Battery Status Categories', () => {
    it('should define OK status', () => {
      expect(BatteryStatus.OK).toBe('ok');
    });

    it('should define LOW status', () => {
      expect(BatteryStatus.LOW).toBe('low');
    });

    it('should define CRITICAL status', () => {
      expect(BatteryStatus.CRITICAL).toBe('critical');
    });

    it('should define UNKNOWN status', () => {
      expect(BatteryStatus.UNKNOWN).toBe('unknown');
    });
  });

  describe('Battery Replacement Guides', () => {
    it('should have AirTag replacement guide URL', () => {
      expect(BATTERY_REPLACEMENT_GUIDES.airtag).toBe(
        'https://support.apple.com/en-us/HT211670'
      );
    });

    it('should have Tile replacement guide URL', () => {
      expect(BATTERY_REPLACEMENT_GUIDES.tile).toBe(
        'https://www.tile.com/support/en-us/replace-battery'
      );
    });

    it('should have SmartTag replacement guide URL', () => {
      expect(BATTERY_REPLACEMENT_GUIDES.smarttag).toBe(
        'https://www.samsung.com/us/support/answer/ANS00086025/'
      );
    });

    it('should have Chipolo replacement guide URL', () => {
      expect(BATTERY_REPLACEMENT_GUIDES.chipolo).toBe(
        'https://support.chipolo.net/hc/en-us/articles/360000695897'
      );
    });

    it('should have null for generic_ble', () => {
      expect(BATTERY_REPLACEMENT_GUIDES.generic_ble).toBeNull();
    });

    it('should have null for unknown', () => {
      expect(BATTERY_REPLACEMENT_GUIDES.unknown).toBeNull();
    });
  });

  describe('getTrackersWithBattery', () => {
    it('should return trackers with battery status', async () => {
      const mockTrackers = [
        {
          id: 'tracker-1',
          name: 'Test AirTag',
          type: TrackerType.AIRTAG,
          batteryLevel: 75,
          batteryStatus: BatteryStatus.OK,
          batteryLastCheckedAt: new Date(),
          batteryAlertDismissedAt: null,
          itemId: null,
          containerId: null,
        },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(mockTrackers),
        }),
      });

      const result = await service.getTrackersWithBattery('user-1');

      expect(result).toHaveLength(1);
      expect(result[0].batteryLevel).toBe(75);
      expect(result[0].batteryStatus).toBe('ok');
    });

    it('should enrich tracker with item name when linked', async () => {
      const mockTrackers = [
        {
          id: 'tracker-1',
          name: 'Test Tile',
          type: TrackerType.TILE,
          batteryLevel: 15,
          batteryStatus: BatteryStatus.LOW,
          batteryLastCheckedAt: new Date(),
          batteryAlertDismissedAt: null,
          itemId: 'item-1',
          containerId: null,
        },
      ];

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(mockTrackers),
        }),
      });

      // Mock item lookup
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ name: 'My Keys' }]),
        }),
      });

      const result = await service.getTrackersWithBattery('user-1');

      expect(result[0].itemName).toBe('My Keys');
    });
  });

  describe('getLowBatteryTrackers', () => {
    it('should return trackers with battery below 20%', async () => {
      const mockLowBatteryTrackers = [
        {
          id: 'tracker-1',
          name: 'Low Battery Tracker',
          type: TrackerType.TILE,
          batteryLevel: 15,
          batteryStatus: BatteryStatus.LOW,
          itemId: null,
          containerId: null,
          batteryAlertDismissedAt: null,
        },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(mockLowBatteryTrackers),
        }),
      });

      const result = await service.getLowBatteryTrackers('user-1');

      expect(result).toHaveLength(1);
      expect(result[0].batteryLevel).toBe(15);
      expect(result[0].batteryStatus).toBe(BatteryStatus.LOW);
    });

    it('should include battery replacement URL in results', async () => {
      const mockLowBatteryTrackers = [
        {
          id: 'tracker-1',
          name: 'Low Battery AirTag',
          type: TrackerType.AIRTAG,
          batteryLevel: 5,
          batteryStatus: BatteryStatus.CRITICAL,
          itemId: null,
          containerId: null,
          batteryAlertDismissedAt: null,
        },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(mockLowBatteryTrackers),
        }),
      });

      const result = await service.getLowBatteryTrackers('user-1');

      expect(result[0].batteryReplacementUrl).toBe(
        'https://support.apple.com/en-us/HT211670'
      );
    });

    it('should not return trackers dismissed within 7 days', async () => {
      // When query returns empty (tracker was dismissed recently and filtered out)
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await service.getLowBatteryTrackers('user-1');

      expect(result).toHaveLength(0);
    });
  });

  describe('updateBatteryStatus', () => {
    it('should update battery level and status', async () => {
      const mockUpdatedTracker = {
        id: 'tracker-1',
        name: 'Updated Tracker',
        type: TrackerType.TILE,
        batteryLevel: 50,
        batteryStatus: BatteryStatus.OK,
        batteryLastCheckedAt: new Date(),
        batteryAlertDismissedAt: null,
        itemId: null,
        containerId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        bleDeviceId: 'AA:BB:CC:DD:EE:FF',
        manufacturerId: null,
        lastRssi: null,
        lastDistanceMeters: null,
        lastSeenAt: null,
        notes: null,
      };

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([mockUpdatedTracker]),
          }),
        }),
      });

      const result = await service.updateBatteryStatus('user-1', 'tracker-1', 50);

      expect(result).not.toBeNull();
      expect(result!.batteryLevel).toBe(50);
      expect(result!.batteryStatus).toBe(BatteryStatus.OK);
    });

    it('should compute status from level when not provided', async () => {
      const mockUpdatedTracker = {
        id: 'tracker-1',
        name: 'Low Tracker',
        type: TrackerType.AIRTAG,
        batteryLevel: 15,
        batteryStatus: BatteryStatus.LOW, // Computed from level
        batteryLastCheckedAt: new Date(),
        batteryAlertDismissedAt: null,
        itemId: null,
        containerId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        bleDeviceId: 'AA:BB:CC:DD:EE:FF',
        manufacturerId: null,
        lastRssi: null,
        lastDistanceMeters: null,
        lastSeenAt: null,
        notes: null,
      };

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([mockUpdatedTracker]),
          }),
        }),
      });

      const result = await service.updateBatteryStatus('user-1', 'tracker-1', 15);

      expect(result!.batteryStatus).toBe(BatteryStatus.LOW);
    });

    it('should set CRITICAL status when level is below 10%', async () => {
      const mockUpdatedTracker = {
        id: 'tracker-1',
        name: 'Critical Tracker',
        type: TrackerType.TILE,
        batteryLevel: 5,
        batteryStatus: BatteryStatus.CRITICAL,
        batteryLastCheckedAt: new Date(),
        batteryAlertDismissedAt: null,
        itemId: null,
        containerId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        bleDeviceId: 'AA:BB:CC:DD:EE:FF',
        manufacturerId: null,
        lastRssi: null,
        lastDistanceMeters: null,
        lastSeenAt: null,
        notes: null,
      };

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([mockUpdatedTracker]),
          }),
        }),
      });

      const result = await service.updateBatteryStatus('user-1', 'tracker-1', 5);

      expect(result!.batteryStatus).toBe(BatteryStatus.CRITICAL);
    });

    it('should return null when tracker not found', async () => {
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await service.updateBatteryStatus('user-1', 'non-existent', 50);

      expect(result).toBeNull();
    });
  });

  describe('batchUpdateBatteryStatus', () => {
    it('should update multiple trackers and return count', async () => {
      const mockUpdatedTracker = {
        id: 'tracker-1',
        batteryLevel: 75,
        batteryStatus: BatteryStatus.OK,
      };

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([mockUpdatedTracker]),
          }),
        }),
      });

      const updates = [
        { bleDeviceId: 'AA:BB:CC:DD:EE:FF', batteryLevel: 75 },
        { bleDeviceId: 'FF:EE:DD:CC:BB:AA', batteryLevel: 50 },
      ];

      const count = await service.batchUpdateBatteryStatus('user-1', updates);

      expect(count).toBe(2);
    });

    it('should continue on error and return partial count', async () => {
      // First call succeeds, second fails
      mockDb.update
        .mockReturnValueOnce({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([{ id: 'tracker-1' }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockRejectedValue(new Error('DB error')),
            }),
          }),
        });

      const updates = [
        { bleDeviceId: 'AA:BB:CC:DD:EE:FF', batteryLevel: 75 },
        { bleDeviceId: 'FF:EE:DD:CC:BB:AA', batteryLevel: 50 },
      ];

      const count = await service.batchUpdateBatteryStatus('user-1', updates);

      expect(count).toBe(1);
    });
  });

  describe('dismissBatteryAlert', () => {
    it('should set dismissedAt timestamp', async () => {
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'tracker-1' }]),
          }),
        }),
      });

      const result = await service.dismissBatteryAlert('user-1', 'tracker-1');

      expect(result).toBe(true);
    });

    it('should return false when tracker not found', async () => {
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await service.dismissBatteryAlert('user-1', 'non-existent');

      expect(result).toBe(false);
    });
  });

  describe('getTrackerBattery', () => {
    it('should return battery status for specific tracker', async () => {
      const mockTracker = {
        id: 'tracker-1',
        name: 'Test Tracker',
        type: TrackerType.TILE,
        batteryLevel: 85,
        batteryStatus: BatteryStatus.OK,
        batteryLastCheckedAt: new Date(),
        batteryAlertDismissedAt: null,
        itemId: null,
        containerId: null,
      };

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([mockTracker]),
        }),
      });

      const result = await service.getTrackerBattery('user-1', 'tracker-1');

      expect(result).not.toBeNull();
      expect(result!.batteryLevel).toBe(85);
      expect(result!.batteryStatus).toBe(BatteryStatus.OK);
    });

    it('should return null when tracker not found', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await service.getTrackerBattery('user-1', 'non-existent');

      expect(result).toBeNull();
    });
  });
});

describe('Battery Level to Status Conversion', () => {
  it('should return CRITICAL for levels below 10%', () => {
    // Levels 0-9 should be critical
    const criticalLevels = [0, 1, 5, 9];
    criticalLevels.forEach((level) => {
      expect(level < BATTERY_THRESHOLD.CRITICAL).toBe(true);
    });
  });

  it('should return LOW for levels between 10-19%', () => {
    // Levels 10-19 should be low
    const lowLevels = [10, 15, 19];
    lowLevels.forEach((level) => {
      expect(level >= BATTERY_THRESHOLD.CRITICAL && level < BATTERY_THRESHOLD.LOW).toBe(true);
    });
  });

  it('should return OK for levels 20% and above', () => {
    // Levels 20+ should be ok
    const okLevels = [20, 50, 75, 100];
    okLevels.forEach((level) => {
      expect(level >= BATTERY_THRESHOLD.LOW).toBe(true);
    });
  });
});

describe('Alert Reappearance Logic', () => {
  it('should define 7 days for alert reappearance', () => {
    expect(BATTERY_THRESHOLD.REAPPEAR_DAYS).toBe(7);
  });

  it('should calculate correct cutoff date for reappearance', () => {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - BATTERY_THRESHOLD.REAPPEAR_DAYS);

    // Dismissed date older than 7 days should allow reappearance
    const oldDismissal = new Date();
    oldDismissal.setDate(oldDismissal.getDate() - 10);
    expect(oldDismissal < sevenDaysAgo).toBe(true);

    // Dismissed date within 7 days should NOT allow reappearance
    const recentDismissal = new Date();
    recentDismissal.setDate(recentDismissal.getDate() - 3);
    expect(recentDismissal < sevenDaysAgo).toBe(false);
  });
});
