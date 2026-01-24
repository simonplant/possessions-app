/**
 * AirTag Service
 *
 * Provides Apple AirTag integration for tracking items and containers.
 *
 * Apple FindMy Network Considerations:
 * - Apple's FindMy SDK is not publicly available for third-party apps
 * - AirTags can be detected via Bluetooth Low Energy (BLE) scanning
 * - Actual location tracking requires opening the FindMy app
 * - We respect Apple's privacy requirements by not storing location data
 *
 * Integration approach:
 * 1. Discover AirTags via BLE (using Apple's manufacturer ID)
 * 2. Associate AirTags with containers/items in our database
 * 3. Show proximity information when AirTag is in BLE range
 * 4. Launch FindMy app for precise location tracking
 *
 * HW-009: AirTag SDK integration - Apple tracker support
 */

import { logError, logWarning } from '@/lib/error-logger';
import type { BleDevice, BleScanResult, TrackerWithProximity } from '@/services/bluetooth';
import type { ProximityCategory } from '@/db/schema/trackers';

/**
 * Apple Manufacturer ID in BLE advertisements
 * Used to identify Apple devices including AirTags
 */
export const APPLE_MANUFACTURER_ID = 0x004c;

/**
 * Apple FindMy device types detected in BLE data
 */
export const FindMyDeviceType = {
  AIRTAG: 'airtag',
  AIRPODS: 'airpods',
  AIRPODS_PRO: 'airpods_pro',
  AIRPODS_MAX: 'airpods_max',
  APPLE_WATCH: 'apple_watch',
  MACBOOK: 'macbook',
  IPHONE: 'iphone',
  IPAD: 'ipad',
  UNKNOWN: 'unknown',
} as const;

export type FindMyDeviceType = (typeof FindMyDeviceType)[keyof typeof FindMyDeviceType];

/**
 * AirTag discovery result
 */
export interface DiscoveredAirTag {
  /** BLE device identifier */
  deviceId: string;
  /** Device name if advertised */
  name: string | null;
  /** Detected Apple device type */
  deviceType: FindMyDeviceType;
  /** RSSI signal strength */
  rssi: number;
  /** Estimated distance in meters */
  distanceMeters: number;
  /** Proximity category */
  proximity: ProximityCategory;
  /** When the device was discovered */
  discoveredAt: Date;
  /** Raw manufacturer data for debugging */
  manufacturerData?: string;
}

/**
 * AirTag scan options
 */
export interface AirTagScanOptions {
  /** Duration in milliseconds (default: 10000ms) */
  duration?: number;
  /** Whether to filter only for AirTags vs all Apple devices */
  airTagsOnly?: boolean;
}

/**
 * AirTag scan result
 */
export interface AirTagScanResult {
  /** Whether scan completed successfully */
  success: boolean;
  /** Error message if scan failed */
  error?: string;
  /** Discovered AirTags and Apple devices */
  devices: DiscoveredAirTag[];
  /** Duration of scan in milliseconds */
  durationMs: number;
  /** Platform-specific notes */
  platformNotes?: string;
}

/**
 * AirTag availability status
 */
export interface AirTagAvailability {
  /** Whether AirTag features are available */
  isAvailable: boolean;
  /** Whether we're on iOS (full FindMy integration) */
  isIOS: boolean;
  /** Whether Bluetooth is available for scanning */
  hasBluetooth: boolean;
  /** Whether FindMy app can be opened */
  canOpenFindMy: boolean;
  /** User-friendly status message */
  statusMessage: string;
}

/**
 * FindMy deep link types
 */
export type FindMyAction = 'open' | 'items' | 'devices' | 'people';

/**
 * AirTag Service - Client-side singleton
 *
 * Manages AirTag discovery and FindMy app integration.
 * Uses BLE scanning for detection and URL schemes for FindMy integration.
 */
export class AirTagService {
  private static instance: AirTagService | null = null;
  private bleScanner: BleScanner | null = null;
  private platform: 'ios' | 'android' | 'web' = 'web';
  private isInitialized = false;

  private constructor() {}

  static getInstance(): AirTagService {
    if (!AirTagService.instance) {
      AirTagService.instance = new AirTagService();
    }
    return AirTagService.instance;
  }

  /**
   * Initialize the AirTag service
   * Must be called before using other methods
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Detect platform
      const capacitorModule = await this.getCapacitorModule();
      if (capacitorModule?.isNativePlatform()) {
        this.platform = capacitorModule.getPlatform() as 'ios' | 'android';
      }

      // Initialize BLE scanner
      const bluetoothModule = await this.getBluetoothModule();
      if (bluetoothModule) {
        this.bleScanner = bluetoothModule.BleScanner.getInstance();
      }

      this.isInitialized = true;
    } catch (error) {
      logError(error, {
        componentName: 'AirTagService',
        userAction: 'initialize',
      });
      // Still mark as initialized to prevent repeated attempts
      this.isInitialized = true;
    }
  }

  /**
   * Check AirTag feature availability
   */
  async checkAvailability(): Promise<AirTagAvailability> {
    await this.initialize();

    const hasBluetooth = this.bleScanner
      ? await this.bleScanner.isAvailable()
      : false;

    const isIOS = this.platform === 'ios';

    // AirTag discovery works on any platform with BLE
    // Full FindMy integration only works on iOS
    const isAvailable = hasBluetooth;

    let statusMessage: string;
    if (!hasBluetooth) {
      statusMessage = 'Bluetooth is required to detect AirTags';
    } else if (isIOS) {
      statusMessage = 'Full AirTag support with FindMy integration';
    } else if (this.platform === 'android') {
      statusMessage = 'AirTag detection available (FindMy requires iOS)';
    } else {
      statusMessage = 'AirTag detection available on mobile app';
    }

    return {
      isAvailable,
      isIOS,
      hasBluetooth,
      canOpenFindMy: isIOS,
      statusMessage,
    };
  }

  /**
   * Scan for nearby AirTags
   *
   * Uses BLE scanning to detect Apple devices by manufacturer ID.
   * On Android, AirTag detection may be limited due to Apple's
   * rotating MAC address and encryption.
   */
  async scanForAirTags(options: AirTagScanOptions = {}): Promise<AirTagScanResult> {
    await this.initialize();

    const startTime = Date.now();
    const duration = options.duration ?? 10000;

    if (!this.bleScanner) {
      return {
        success: false,
        error: 'Bluetooth scanner not available',
        devices: [],
        durationMs: Date.now() - startTime,
        platformNotes: this.getPlatformNotes(),
      };
    }

    try {
      // Perform BLE scan
      const scanResult = await this.bleScanner.scan({
        duration,
        mode: 'balanced',
      });

      if (!scanResult.success) {
        return {
          success: false,
          error: scanResult.error,
          devices: [],
          durationMs: scanResult.durationMs,
          platformNotes: this.getPlatformNotes(),
        };
      }

      // Filter for Apple devices
      const appleDevices = this.filterAppleDevices(
        scanResult.devices,
        options.airTagsOnly ?? false
      );

      return {
        success: true,
        devices: appleDevices,
        durationMs: scanResult.durationMs,
        platformNotes: this.getPlatformNotes(),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Scan failed';
      logError(error, {
        componentName: 'AirTagService',
        userAction: 'scanForAirTags',
        metadata: { duration },
      });

      return {
        success: false,
        error: message,
        devices: [],
        durationMs: Date.now() - startTime,
        platformNotes: this.getPlatformNotes(),
      };
    }
  }

  /**
   * Open FindMy app for tracking
   *
   * Opens the Apple FindMy app to the items section.
   * Only works on iOS - returns false on other platforms.
   *
   * @param action - Which section of FindMy to open
   * @returns Whether the app was successfully opened
   */
  async openFindMyApp(action: FindMyAction = 'items'): Promise<boolean> {
    await this.initialize();

    if (this.platform !== 'ios') {
      logWarning('FindMy app only available on iOS', {
        componentName: 'AirTagService',
        userAction: 'openFindMyApp',
        metadata: { platform: this.platform },
      });
      return false;
    }

    try {
      // FindMy URL schemes:
      // findmy:// - Opens FindMy app
      // findmy://items - Opens to Items tab (AirTags)
      // findmy://devices - Opens to Devices tab
      // findmy://people - Opens to People tab
      const url = action === 'open' ? 'findmy://' : `findmy://${action}`;

      // Use Capacitor App plugin to open URL
      const appModule = await this.getAppModule();
      if (appModule) {
        await appModule.openUrl({ url });
        return true;
      }

      // Fallback for web (won't work but provides consistent API)
      if (typeof window !== 'undefined') {
        window.location.href = url;
        return true;
      }

      return false;
    } catch (error) {
      logError(error, {
        componentName: 'AirTagService',
        userAction: 'openFindMyApp',
        metadata: { action },
      });
      return false;
    }
  }

  /**
   * Get battery-friendly scan settings
   *
   * Returns optimized scan options for background or repeated scanning
   * to minimize battery impact per Apple's requirements.
   */
  getBatteryOptimizedScanOptions(): AirTagScanOptions {
    return {
      duration: 5000, // Shorter scan
      airTagsOnly: true, // Less processing
    };
  }

  /**
   * Convert a BLE device to AirTag tracker format
   */
  toTrackerFormat(device: DiscoveredAirTag): Partial<TrackerWithProximity> {
    return {
      name: device.name || `AirTag ${device.deviceId.substring(0, 6)}`,
      type: 'airtag',
      bleDeviceId: device.deviceId,
      lastRssi: device.rssi,
      lastDistanceMeters: Math.round(device.distanceMeters),
      lastSeenAt: device.discoveredAt,
      proximity: device.proximity,
    };
  }

  /**
   * Check if a device ID looks like an AirTag
   *
   * Note: Due to Apple's privacy protections, AirTag MAC addresses
   * rotate frequently. This is a best-effort check based on
   * manufacturer data patterns.
   */
  isLikelyAirTag(device: BleDevice): boolean {
    // Check for Apple manufacturer data
    if (!device.manufacturerData) return false;

    // Apple's manufacturer ID in hex
    const hasAppleId = device.manufacturerData.toLowerCase().includes('4c00');
    if (!hasAppleId) return false;

    // AirTags typically advertise with specific patterns
    // This is heuristic-based since Apple doesn't document the format
    const manufacturerData = device.manufacturerData.toLowerCase();

    // Check for FindMy network advertisement pattern
    // AirTags use a specific byte pattern for FindMy
    const hasFindMyPattern =
      manufacturerData.includes('1219') || // FindMy accessory type
      manufacturerData.includes('1019'); // Alternative pattern

    return hasFindMyPattern;
  }

  // ============================================================
  // Private Methods
  // ============================================================

  private filterAppleDevices(
    devices: BleDevice[],
    airTagsOnly: boolean
  ): DiscoveredAirTag[] {
    const result: DiscoveredAirTag[] = [];

    for (const device of devices) {
      // Check for Apple manufacturer data
      if (!this.hasAppleManufacturerData(device)) continue;

      const deviceType = this.detectAppleDeviceType(device);

      // Filter if airTagsOnly is requested
      if (airTagsOnly && deviceType !== FindMyDeviceType.AIRTAG) continue;

      result.push({
        deviceId: device.deviceId,
        name: device.name,
        deviceType,
        rssi: device.rssi,
        distanceMeters: device.distanceMeters,
        proximity: device.proximity,
        discoveredAt: device.discoveredAt,
        manufacturerData: device.manufacturerData,
      });
    }

    // Sort by signal strength (closest first)
    result.sort((a, b) => b.rssi - a.rssi);

    return result;
  }

  private hasAppleManufacturerData(device: BleDevice): boolean {
    if (!device.manufacturerData) return false;

    // Apple manufacturer ID is 0x004C (76 in decimal)
    // In BLE ads, it appears as little-endian: 4C 00
    const data = device.manufacturerData.toLowerCase();
    return data.startsWith('4c00') || data.includes('4c00');
  }

  private detectAppleDeviceType(device: BleDevice): FindMyDeviceType {
    const name = device.name?.toLowerCase() || '';
    const data = device.manufacturerData?.toLowerCase() || '';

    // Check device name first (more reliable when available)
    if (name.includes('airtag')) return FindMyDeviceType.AIRTAG;
    if (name.includes('airpods max')) return FindMyDeviceType.AIRPODS_MAX;
    if (name.includes('airpods pro')) return FindMyDeviceType.AIRPODS_PRO;
    if (name.includes('airpods')) return FindMyDeviceType.AIRPODS;
    if (name.includes('watch')) return FindMyDeviceType.APPLE_WATCH;
    if (name.includes('macbook')) return FindMyDeviceType.MACBOOK;
    if (name.includes('iphone')) return FindMyDeviceType.IPHONE;
    if (name.includes('ipad')) return FindMyDeviceType.IPAD;

    // Check manufacturer data patterns
    // AirTags use FindMy accessory type indicators
    if (data.includes('1219') || data.includes('1019')) {
      return FindMyDeviceType.AIRTAG;
    }

    // AirPods patterns (different advertisement format)
    if (data.includes('0719') || data.includes('0f19')) {
      return FindMyDeviceType.AIRPODS;
    }

    return FindMyDeviceType.UNKNOWN;
  }

  private getPlatformNotes(): string {
    if (this.platform === 'ios') {
      return 'Full FindMy integration available. Tap "Find" to open FindMy app for precise location.';
    }
    if (this.platform === 'android') {
      return 'AirTag detection via Bluetooth. Precise location requires an iPhone with FindMy.';
    }
    return 'AirTag scanning requires the mobile app with Bluetooth access.';
  }

  private async getCapacitorModule(): Promise<CapacitorModule | null> {
    try {
      const capacitorModule = await import('@capacitor/core');
      return {
        isNativePlatform: () => capacitorModule.Capacitor.isNativePlatform(),
        getPlatform: () => capacitorModule.Capacitor.getPlatform(),
      };
    } catch {
      return null;
    }
  }

  private async getBluetoothModule(): Promise<BluetoothModule | null> {
    try {
      const bluetoothModule = await import('@/services/bluetooth');
      return {
        BleScanner: bluetoothModule.BleScanner,
      };
    } catch {
      return null;
    }
  }

  private async getAppModule(): Promise<AppModule | null> {
    try {
      const appModule = await import('@capacitor/app');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const appPlugin = appModule.App as any;
      return {
        openUrl: (options: { url: string }) => appPlugin.openUrl(options),
      };
    } catch {
      return null;
    }
  }
}

// ============================================================
// Type Definitions
// ============================================================

interface BleScanner {
  isAvailable(): Promise<boolean>;
  scan(options?: { duration?: number; mode?: string }): Promise<BleScanResult>;
}

interface CapacitorModule {
  isNativePlatform(): boolean;
  getPlatform(): string;
}

interface BluetoothModule {
  BleScanner: {
    getInstance(): BleScanner;
  };
}

interface AppModule {
  openUrl(options: { url: string }): Promise<void>;
}

/**
 * Singleton accessor for the AirTag service
 */
export function getAirTagService(): AirTagService {
  return AirTagService.getInstance();
}

/**
 * Permission explanation for AirTag features
 */
export const AIRTAG_PERMISSION_EXPLANATION = {
  bluetooth: {
    title: 'Bluetooth Access Required',
    message:
      'Bluetooth is needed to detect your AirTags when they are nearby. ' +
      'This helps you find items and containers with attached AirTags.',
    purpose: 'Detect nearby AirTags',
  },
} as const;

/**
 * Privacy policy notes for AirTag features
 *
 * These notes should be displayed to users to comply with
 * Apple's privacy requirements for FindMy accessories.
 */
export const AIRTAG_PRIVACY_NOTES = {
  dataCollection:
    'We only detect AirTag proximity when you scan. ' +
    'Location data is stored by Apple in the FindMy app, not in this app.',
  locationAccess:
    'Precise AirTag location is only available through Apple\'s FindMy app. ' +
    'We open FindMy for you when you tap "Find".',
  batteryImpact:
    'AirTag scanning uses Bluetooth and may impact battery life. ' +
    'Scans are limited to reduce power consumption.',
} as const;
