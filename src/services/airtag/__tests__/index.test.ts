/**
 * AirTag Service Tests
 *
 * HW-009: AirTag SDK integration - Apple tracker support
 */

import {
  AirTagService,
  getAirTagService,
  APPLE_MANUFACTURER_ID,
  FindMyDeviceType,
  AIRTAG_PERMISSION_EXPLANATION,
  AIRTAG_PRIVACY_NOTES,
} from '../index';
import type { BleDevice } from '@/services/bluetooth';

// Mock BleScanner
const mockIsAvailable = jest.fn();
const mockScan = jest.fn();

jest.mock('@/services/bluetooth', () => ({
  BleScanner: {
    getInstance: () => ({
      isAvailable: mockIsAvailable,
      scan: mockScan,
    }),
  },
}));

// Mock Capacitor
const mockIsNativePlatform = jest.fn();
const mockGetPlatform = jest.fn();

jest.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => mockIsNativePlatform(),
    getPlatform: () => mockGetPlatform(),
  },
}));

// Mock Capacitor App
const mockOpenUrl = jest.fn();

jest.mock('@capacitor/app', () => ({
  App: {
    openUrl: (options: { url: string }) => mockOpenUrl(options),
  },
}));

// Mock error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
  logWarning: jest.fn(),
}));

describe('AirTagService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset singleton for each test
    // @ts-expect-error - accessing private static for testing
    AirTagService.instance = null;
  });

  describe('getInstance', () => {
    it('returns singleton instance', () => {
      const instance1 = AirTagService.getInstance();
      const instance2 = AirTagService.getInstance();

      expect(instance1).toBe(instance2);
    });
  });

  describe('getAirTagService', () => {
    it('returns the singleton instance', () => {
      const service = getAirTagService();

      expect(service).toBeInstanceOf(AirTagService);
    });
  });

  describe('checkAvailability', () => {
    it('returns available on iOS with Bluetooth', async () => {
      mockIsNativePlatform.mockReturnValue(true);
      mockGetPlatform.mockReturnValue('ios');
      mockIsAvailable.mockResolvedValue(true);

      const service = getAirTagService();
      const availability = await service.checkAvailability();

      expect(availability.isAvailable).toBe(true);
      expect(availability.isIOS).toBe(true);
      expect(availability.hasBluetooth).toBe(true);
      expect(availability.canOpenFindMy).toBe(true);
      expect(availability.statusMessage).toContain('Full AirTag support');
    });

    it('returns partial availability on Android', async () => {
      mockIsNativePlatform.mockReturnValue(true);
      mockGetPlatform.mockReturnValue('android');
      mockIsAvailable.mockResolvedValue(true);

      const service = getAirTagService();
      const availability = await service.checkAvailability();

      expect(availability.isAvailable).toBe(true);
      expect(availability.isIOS).toBe(false);
      expect(availability.hasBluetooth).toBe(true);
      expect(availability.canOpenFindMy).toBe(false);
      expect(availability.statusMessage).toContain('FindMy requires iOS');
    });

    it('returns unavailable without Bluetooth', async () => {
      mockIsNativePlatform.mockReturnValue(true);
      mockGetPlatform.mockReturnValue('ios');
      mockIsAvailable.mockResolvedValue(false);

      const service = getAirTagService();
      const availability = await service.checkAvailability();

      expect(availability.isAvailable).toBe(false);
      expect(availability.hasBluetooth).toBe(false);
      expect(availability.statusMessage).toContain('Bluetooth is required');
    });

    it('returns web message for web platform', async () => {
      mockIsNativePlatform.mockReturnValue(false);

      const service = getAirTagService();
      const availability = await service.checkAvailability();

      expect(availability.isIOS).toBe(false);
      expect(availability.statusMessage).toContain('mobile app');
    });
  });

  describe('scanForAirTags', () => {
    beforeEach(() => {
      mockIsNativePlatform.mockReturnValue(true);
      mockGetPlatform.mockReturnValue('ios');
      mockIsAvailable.mockResolvedValue(true);
    });

    it('returns discovered AirTags', async () => {
      const mockDevices: BleDevice[] = [
        {
          deviceId: 'AA:BB:CC:DD:EE:FF',
          name: 'AirTag',
          rssi: -50,
          distanceMeters: 2,
          proximity: 'near',
          manufacturerData: '4c001219test',
          discoveredAt: new Date(),
        },
        {
          deviceId: 'FF:EE:DD:CC:BB:AA',
          name: 'Generic Device',
          rssi: -70,
          distanceMeters: 5,
          proximity: 'medium',
          discoveredAt: new Date(),
        },
      ];

      mockScan.mockResolvedValue({
        success: true,
        devices: mockDevices,
        durationMs: 5000,
        matchedTrackers: [],
      });

      const service = getAirTagService();
      const result = await service.scanForAirTags({ duration: 5000 });

      expect(result.success).toBe(true);
      expect(result.devices.length).toBe(1); // Only Apple device
      expect(result.devices[0].deviceType).toBe(FindMyDeviceType.AIRTAG);
    });

    it('filters by airTagsOnly option', async () => {
      const mockDevices: BleDevice[] = [
        {
          deviceId: 'AA:BB:CC:DD:EE:FF',
          name: 'AirTag',
          rssi: -50,
          distanceMeters: 2,
          proximity: 'near',
          manufacturerData: '4c001219test',
          discoveredAt: new Date(),
        },
        {
          deviceId: '11:22:33:44:55:66',
          name: 'AirPods',
          rssi: -60,
          distanceMeters: 3,
          proximity: 'near',
          manufacturerData: '4c000719test',
          discoveredAt: new Date(),
        },
      ];

      mockScan.mockResolvedValue({
        success: true,
        devices: mockDevices,
        durationMs: 5000,
        matchedTrackers: [],
      });

      const service = getAirTagService();
      const result = await service.scanForAirTags({ airTagsOnly: true });

      expect(result.success).toBe(true);
      expect(result.devices.length).toBe(1);
      expect(result.devices[0].deviceType).toBe(FindMyDeviceType.AIRTAG);
    });

    it('returns error when Bluetooth unavailable', async () => {
      mockIsAvailable.mockResolvedValue(false);

      const service = getAirTagService();
      // Re-initialize to pick up new availability
      await service.checkAvailability();
      const result = await service.scanForAirTags();

      expect(result.success).toBe(false);
      expect(result.error).toContain('not available');
    });

    it('returns error when scan fails', async () => {
      mockScan.mockResolvedValue({
        success: false,
        error: 'Bluetooth permission denied',
        devices: [],
        durationMs: 0,
        matchedTrackers: [],
      });

      const service = getAirTagService();
      const result = await service.scanForAirTags();

      expect(result.success).toBe(false);
      expect(result.error).toBe('Bluetooth permission denied');
    });

    it('includes platform notes', async () => {
      mockScan.mockResolvedValue({
        success: true,
        devices: [],
        durationMs: 5000,
        matchedTrackers: [],
      });

      const service = getAirTagService();
      const result = await service.scanForAirTags();

      expect(result.platformNotes).toBeDefined();
      expect(result.platformNotes).toContain('FindMy');
    });
  });

  describe('openFindMyApp', () => {
    it('opens FindMy on iOS', async () => {
      mockIsNativePlatform.mockReturnValue(true);
      mockGetPlatform.mockReturnValue('ios');
      mockOpenUrl.mockResolvedValue(undefined);

      const service = getAirTagService();
      await service.checkAvailability();
      const result = await service.openFindMyApp('items');

      expect(result).toBe(true);
      expect(mockOpenUrl).toHaveBeenCalledWith({ url: 'findmy://items' });
    });

    it('opens FindMy root when action is open', async () => {
      mockIsNativePlatform.mockReturnValue(true);
      mockGetPlatform.mockReturnValue('ios');
      mockOpenUrl.mockResolvedValue(undefined);

      const service = getAirTagService();
      await service.checkAvailability();
      const result = await service.openFindMyApp('open');

      expect(result).toBe(true);
      expect(mockOpenUrl).toHaveBeenCalledWith({ url: 'findmy://' });
    });

    it('returns false on Android', async () => {
      mockIsNativePlatform.mockReturnValue(true);
      mockGetPlatform.mockReturnValue('android');

      const service = getAirTagService();
      await service.checkAvailability();
      const result = await service.openFindMyApp('items');

      expect(result).toBe(false);
      expect(mockOpenUrl).not.toHaveBeenCalled();
    });

    it('returns false on web', async () => {
      mockIsNativePlatform.mockReturnValue(false);

      const service = getAirTagService();
      await service.checkAvailability();
      const result = await service.openFindMyApp('items');

      expect(result).toBe(false);
    });
  });

  describe('getBatteryOptimizedScanOptions', () => {
    it('returns optimized options for battery saving', () => {
      const service = getAirTagService();
      const options = service.getBatteryOptimizedScanOptions();

      expect(options.duration).toBeLessThan(10000);
      expect(options.airTagsOnly).toBe(true);
    });
  });

  describe('toTrackerFormat', () => {
    it('converts discovered AirTag to tracker format', () => {
      const service = getAirTagService();
      const airTag = {
        deviceId: 'AA:BB:CC:DD:EE:FF',
        name: 'My AirTag',
        deviceType: 'airtag' as const,
        rssi: -55,
        distanceMeters: 2.5,
        proximity: 'near' as const,
        discoveredAt: new Date(),
      };

      const tracker = service.toTrackerFormat(airTag);

      expect(tracker.name).toBe('My AirTag');
      expect(tracker.type).toBe('airtag');
      expect(tracker.bleDeviceId).toBe('AA:BB:CC:DD:EE:FF');
      expect(tracker.lastRssi).toBe(-55);
      expect(tracker.proximity).toBe('near');
    });

    it('generates name from device ID when name is null', () => {
      const service = getAirTagService();
      const airTag = {
        deviceId: 'AA:BB:CC:DD:EE:FF',
        name: null,
        deviceType: 'airtag' as const,
        rssi: -55,
        distanceMeters: 2.5,
        proximity: 'near' as const,
        discoveredAt: new Date(),
      };

      const tracker = service.toTrackerFormat(airTag);

      expect(tracker.name).toBe('AirTag AA:BB:');
    });
  });

  describe('isLikelyAirTag', () => {
    it('returns true for AirTag manufacturer data', () => {
      const service = getAirTagService();
      const device: BleDevice = {
        deviceId: 'AA:BB:CC:DD:EE:FF',
        name: null,
        rssi: -60,
        distanceMeters: 3,
        proximity: 'near',
        manufacturerData: '4c001219abcdef',
        discoveredAt: new Date(),
      };

      expect(service.isLikelyAirTag(device)).toBe(true);
    });

    it('returns false for non-Apple devices', () => {
      const service = getAirTagService();
      const device: BleDevice = {
        deviceId: 'AA:BB:CC:DD:EE:FF',
        name: null,
        rssi: -60,
        distanceMeters: 3,
        proximity: 'near',
        manufacturerData: 'abcd1234',
        discoveredAt: new Date(),
      };

      expect(service.isLikelyAirTag(device)).toBe(false);
    });

    it('returns false without manufacturer data', () => {
      const service = getAirTagService();
      const device: BleDevice = {
        deviceId: 'AA:BB:CC:DD:EE:FF',
        name: null,
        rssi: -60,
        distanceMeters: 3,
        proximity: 'near',
        discoveredAt: new Date(),
      };

      expect(service.isLikelyAirTag(device)).toBe(false);
    });

    it('returns false for non-AirTag Apple devices', () => {
      const service = getAirTagService();
      const device: BleDevice = {
        deviceId: 'AA:BB:CC:DD:EE:FF',
        name: null,
        rssi: -60,
        distanceMeters: 3,
        proximity: 'near',
        manufacturerData: '4c000719abcdef', // AirPods pattern
        discoveredAt: new Date(),
      };

      expect(service.isLikelyAirTag(device)).toBe(false);
    });
  });

  describe('Constants', () => {
    it('exports correct Apple manufacturer ID', () => {
      expect(APPLE_MANUFACTURER_ID).toBe(0x004c);
    });

    it('exports FindMyDeviceType enum', () => {
      expect(FindMyDeviceType.AIRTAG).toBe('airtag');
      expect(FindMyDeviceType.AIRPODS).toBe('airpods');
      expect(FindMyDeviceType.UNKNOWN).toBe('unknown');
    });

    it('exports permission explanation', () => {
      expect(AIRTAG_PERMISSION_EXPLANATION.bluetooth.title).toBeDefined();
      expect(AIRTAG_PERMISSION_EXPLANATION.bluetooth.message).toBeDefined();
      expect(AIRTAG_PERMISSION_EXPLANATION.bluetooth.purpose).toBeDefined();
    });

    it('exports privacy notes', () => {
      expect(AIRTAG_PRIVACY_NOTES.dataCollection).toBeDefined();
      expect(AIRTAG_PRIVACY_NOTES.locationAccess).toBeDefined();
      expect(AIRTAG_PRIVACY_NOTES.batteryImpact).toBeDefined();
    });
  });
});

describe('Device type detection', () => {
  let service: AirTagService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsNativePlatform.mockReturnValue(false);
    // @ts-expect-error - accessing private static for testing
    AirTagService.instance = null;
    service = getAirTagService();
  });

  it('detects AirTag from name', async () => {
    mockIsAvailable.mockResolvedValue(true);
    mockIsNativePlatform.mockReturnValue(true);
    mockGetPlatform.mockReturnValue('ios');

    mockScan.mockResolvedValue({
      success: true,
      devices: [
        {
          deviceId: 'test',
          name: 'AirTag',
          rssi: -50,
          distanceMeters: 2,
          proximity: 'near',
          manufacturerData: '4c00',
          discoveredAt: new Date(),
        },
      ],
      durationMs: 1000,
      matchedTrackers: [],
    });

    const result = await service.scanForAirTags();

    expect(result.devices[0].deviceType).toBe(FindMyDeviceType.AIRTAG);
  });

  it('detects AirPods Pro from name', async () => {
    mockIsAvailable.mockResolvedValue(true);
    mockIsNativePlatform.mockReturnValue(true);
    mockGetPlatform.mockReturnValue('ios');

    mockScan.mockResolvedValue({
      success: true,
      devices: [
        {
          deviceId: 'test',
          name: 'AirPods Pro',
          rssi: -50,
          distanceMeters: 2,
          proximity: 'near',
          manufacturerData: '4c00',
          discoveredAt: new Date(),
        },
      ],
      durationMs: 1000,
      matchedTrackers: [],
    });

    const result = await service.scanForAirTags();

    expect(result.devices[0].deviceType).toBe(FindMyDeviceType.AIRPODS_PRO);
  });

  it('detects Apple Watch from name', async () => {
    mockIsAvailable.mockResolvedValue(true);
    mockIsNativePlatform.mockReturnValue(true);
    mockGetPlatform.mockReturnValue('ios');

    mockScan.mockResolvedValue({
      success: true,
      devices: [
        {
          deviceId: 'test',
          name: "John's Apple Watch",
          rssi: -50,
          distanceMeters: 2,
          proximity: 'near',
          manufacturerData: '4c00',
          discoveredAt: new Date(),
        },
      ],
      durationMs: 1000,
      matchedTrackers: [],
    });

    const result = await service.scanForAirTags();

    expect(result.devices[0].deviceType).toBe(FindMyDeviceType.APPLE_WATCH);
  });
});
