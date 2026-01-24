/**
 * Tile Scanner (Client-side)
 *
 * Provides client-side scanning for Tile devices using BLE.
 * Works alongside the server-side TileService to provide
 * local proximity detection for Tile trackers.
 *
 * Features:
 * - Scan for nearby Tile devices via BLE
 * - Filter devices by Tile-specific service UUIDs
 * - Calculate proximity based on RSSI
 * - Support for all Tile device types
 */

import { rssiToDistance, rssiToProximity, ProximityCategory } from '@/db/schema/trackers';
import { logError } from '@/lib/error-logger';

/**
 * Tile service UUIDs for BLE filtering
 * These are advertised by Tile devices for identification
 */
const TILE_SERVICE_UUIDS = [
  'feed', // Primary Tile service
  '0000feed-0000-1000-8000-00805f9b34fb', // Full UUID format
];

/**
 * Tile manufacturer ID in BLE advertisements
 */
const TILE_MANUFACTURER_ID = '010d'; // Tile's company identifier

/**
 * Discovered Tile device from BLE scan
 */
export interface DiscoveredTileDevice {
  /** BLE device identifier (MAC address or UUID) */
  bleDeviceId: string;
  /** Device name from advertisement */
  name: string | null;
  /** Signal strength in dBm */
  rssi: number;
  /** Estimated distance in meters */
  distanceMeters: number;
  /** Proximity category */
  proximity: ProximityCategory;
  /** Tile-specific identifier from manufacturer data */
  tileId: string | null;
  /** When device was discovered */
  discoveredAt: Date;
}

/**
 * Scan options for Tile discovery
 */
export interface TileScanOptions {
  /** Duration in milliseconds (default: 10000ms) */
  duration?: number;
  /** Filter to only Tile devices */
  tileOnly?: boolean;
}

/**
 * Scan result
 */
export interface TileScanResult {
  success: boolean;
  error?: string;
  devices: DiscoveredTileDevice[];
  durationMs: number;
}

/**
 * Tile Scanner singleton
 * Manages BLE scanning specifically for Tile devices
 */
export class TileScanner {
  private static instance: TileScanner | null = null;
  private isScanning = false;
  private blePlugin: TileBlePluginInterface | null = null;

  private constructor() {}

  static getInstance(): TileScanner {
    if (!TileScanner.instance) {
      TileScanner.instance = new TileScanner();
    }
    return TileScanner.instance;
  }

  /**
   * Check if BLE scanning is available
   */
  async isAvailable(): Promise<boolean> {
    try {
      const plugin = await this.getPlugin();
      if (!plugin) return false;

      const result = await plugin.isEnabled();
      return result.enabled;
    } catch {
      return false;
    }
  }

  /**
   * Request Bluetooth permission
   */
  async requestPermission(): Promise<boolean> {
    try {
      const plugin = await this.getPlugin();
      if (!plugin) return false;

      await plugin.requestPermissions();
      return true;
    } catch (error) {
      logError(error, {
        componentName: 'TileScanner',
        userAction: 'requestPermission',
      });
      return false;
    }
  }

  /**
   * Scan for nearby Tile devices
   */
  async scan(options: TileScanOptions = {}): Promise<TileScanResult> {
    const startTime = Date.now();
    const duration = options.duration ?? 10000;
    const tileOnly = options.tileOnly ?? true;

    if (this.isScanning) {
      return {
        success: false,
        error: 'Scan already in progress',
        devices: [],
        durationMs: 0,
      };
    }

    try {
      const plugin = await this.getPlugin();
      if (!plugin) {
        return {
          success: false,
          error: 'Bluetooth not available on this device',
          devices: [],
          durationMs: Date.now() - startTime,
        };
      }

      const { enabled } = await plugin.isEnabled();
      if (!enabled) {
        return {
          success: false,
          error: 'Bluetooth is disabled. Please enable Bluetooth to find Tile trackers.',
          devices: [],
          durationMs: Date.now() - startTime,
        };
      }

      this.isScanning = true;
      const devices: DiscoveredTileDevice[] = [];

      // Start scanning with Tile-specific filtering
      await plugin.requestLEScan({
        allowDuplicates: false,
        scanMode: 1, // Balanced mode
        ...(tileOnly && { services: TILE_SERVICE_UUIDS }),
      });

      // Listen for discovered devices
      const scanPromise = new Promise<void>((resolve) => {
        const unsubscribe = plugin.addListener('scanResult', (result) => {
          const device = this.parseDevice(result, tileOnly);
          if (device) {
            const existingIndex = devices.findIndex((d) => d.bleDeviceId === device.bleDeviceId);
            if (existingIndex >= 0) {
              devices[existingIndex] = device; // Update with latest RSSI
            } else {
              devices.push(device);
            }
          }
        });

        setTimeout(async () => {
          unsubscribe.remove();
          try {
            await plugin.stopLEScan();
          } catch {
            // Ignore stop errors
          }
          resolve();
        }, duration);
      });

      await scanPromise;
      this.isScanning = false;

      // Sort by signal strength (closest first)
      devices.sort((a, b) => b.rssi - a.rssi);

      return {
        success: true,
        devices,
        durationMs: Date.now() - startTime,
      };
    } catch (error) {
      this.isScanning = false;
      const message = error instanceof Error ? error.message : 'Unknown scan error';

      if (message.includes('permission') || message.includes('denied')) {
        return {
          success: false,
          error: 'Bluetooth permission denied. Please allow Bluetooth access to find Tile trackers.',
          devices: [],
          durationMs: Date.now() - startTime,
        };
      }

      return {
        success: false,
        error: `Tile scan failed: ${message}`,
        devices: [],
        durationMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Stop any ongoing scan
   */
  async stopScan(): Promise<void> {
    if (!this.isScanning) return;

    try {
      const plugin = await this.getPlugin();
      if (plugin) {
        await plugin.stopLEScan();
      }
    } catch {
      // Ignore stop errors
    } finally {
      this.isScanning = false;
    }
  }

  /**
   * Check if currently scanning
   */
  getIsScanning(): boolean {
    return this.isScanning;
  }

  // ============================================================
  // Private Methods
  // ============================================================

  private async getPlugin(): Promise<TileBlePluginInterface | null> {
    if (this.blePlugin) return this.blePlugin;

    try {
      // Dynamic import for SSR compatibility
      const modulePath = '@capacitor-community/bluetooth-le';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const bleModule = (await import(/* webpackIgnore: true */ modulePath)) as any;
      const BleClient = bleModule.BleClient;
      await BleClient.initialize({ androidNeverForLocation: true });
      this.blePlugin = BleClient as TileBlePluginInterface;
      return this.blePlugin;
    } catch {
      return null;
    }
  }

  private parseDevice(
    result: TileScanResultData,
    tileOnly: boolean
  ): DiscoveredTileDevice | null {
    try {
      const rssi = result.rssi ?? -100;
      const distanceMeters = rssiToDistance(rssi);

      // Check if this is a Tile device
      const isTileDevice = this.isTileDevice(result);

      if (tileOnly && !isTileDevice) {
        return null;
      }

      // Extract Tile ID from manufacturer data if available
      const tileId = this.extractTileId(result);

      return {
        bleDeviceId: result.device?.deviceId ?? '',
        name: result.device?.name ?? result.localName ?? null,
        rssi,
        distanceMeters,
        proximity: rssiToProximity(rssi),
        tileId,
        discoveredAt: new Date(),
      };
    } catch {
      return null;
    }
  }

  private isTileDevice(result: TileScanResultData): boolean {
    // Check for Tile service UUIDs
    if (result.uuids) {
      const hasServiceUuid = result.uuids.some((uuid) =>
        TILE_SERVICE_UUIDS.some((tileUuid) => uuid.toLowerCase().includes(tileUuid.toLowerCase()))
      );
      if (hasServiceUuid) return true;
    }

    // Check for Tile manufacturer ID
    if (result.manufacturerData) {
      const hasManufacturerId = Object.keys(result.manufacturerData).some(
        (key) => key.toLowerCase() === TILE_MANUFACTURER_ID
      );
      if (hasManufacturerId) return true;
    }

    // Check device name for "Tile"
    const name = result.device?.name ?? result.localName ?? '';
    if (name.toLowerCase().includes('tile')) {
      return true;
    }

    return false;
  }

  private extractTileId(result: TileScanResultData): string | null {
    // Tile ID is typically embedded in manufacturer data
    if (result.manufacturerData && result.manufacturerData[TILE_MANUFACTURER_ID]) {
      const data = result.manufacturerData[TILE_MANUFACTURER_ID];
      // First 8 bytes typically contain the Tile ID
      if (data.length >= 16) {
        return data.substring(0, 16);
      }
    }
    return null;
  }
}

// ============================================================
// Type Definitions
// ============================================================

interface TileBlePluginInterface {
  isEnabled(): Promise<{ enabled: boolean }>;
  requestPermissions(): Promise<void>;
  requestLEScan(options: {
    allowDuplicates: boolean;
    scanMode: number;
    services?: string[];
  }): Promise<void>;
  stopLEScan(): Promise<void>;
  addListener(
    event: 'scanResult',
    callback: (result: TileScanResultData) => void
  ): { remove: () => void };
}

interface TileScanResultData {
  device?: {
    deviceId: string;
    name?: string;
  };
  localName?: string;
  rssi?: number;
  manufacturerData?: Record<string, string>;
  uuids?: string[];
}
