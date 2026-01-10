/**
 * Bluetooth Service
 *
 * Provides Bluetooth Low Energy (BLE) scanning capabilities for tracking
 * items and containers with attached BLE trackers.
 *
 * Uses @capacitor-community/bluetooth-le plugin for native BLE access
 * with graceful fallback for unsupported platforms.
 */

import { Database } from '@/db/client';
import { trackers, TrackerType, rssiToDistance, rssiToProximity } from '@/db/schema/trackers';
import { eq, and, desc, sql } from 'drizzle-orm';
import { logError } from '@/lib/error-logger';

/**
 * Scan mode for BLE scanning
 */
export type ScanMode = 'low_power' | 'balanced' | 'low_latency';

/**
 * BLE scan options
 */
export interface BleScanOptions {
  /** Duration in milliseconds (default: 10000ms = 10s) */
  duration?: number;
  /** Scan mode affecting battery/accuracy tradeoff */
  mode?: ScanMode;
  /** Filter by known tracker IDs only */
  knownTrackersOnly?: boolean;
}

/**
 * Discovered BLE device
 */
export interface BleDevice {
  /** Device identifier (MAC address or UUID) */
  deviceId: string;
  /** Local name broadcasted by device (if available) */
  name: string | null;
  /** Received Signal Strength Indicator in dBm */
  rssi: number;
  /** Estimated distance in meters */
  distanceMeters: number;
  /** Proximity category */
  proximity: 'immediate' | 'near' | 'medium' | 'far' | 'unknown';
  /** Manufacturer data if available */
  manufacturerData?: string;
  /** Service UUIDs advertised by device */
  serviceUuids?: string[];
  /** Timestamp of discovery */
  discoveredAt: Date;
}

/**
 * Scan result with discovered devices
 */
export interface BleScanResult {
  /** Whether scan completed successfully */
  success: boolean;
  /** Error message if scan failed */
  error?: string;
  /** Discovered devices */
  devices: BleDevice[];
  /** Duration of scan in milliseconds */
  durationMs: number;
  /** Devices matched to known trackers */
  matchedTrackers: MatchedTracker[];
}

/**
 * A BLE device matched to a known tracker in the database
 */
export interface MatchedTracker {
  trackerId: string;
  trackerName: string;
  trackerType: TrackerType;
  device: BleDevice;
  linkedItemId: string | null;
  linkedContainerId: string | null;
}

/**
 * Tracker with current proximity info
 */
export interface TrackerWithProximity {
  id: string;
  name: string;
  type: TrackerType;
  bleDeviceId: string;
  itemId: string | null;
  containerId: string | null;
  lastRssi: number | null;
  lastDistanceMeters: number | null;
  lastSeenAt: Date | null;
  proximity: 'immediate' | 'near' | 'medium' | 'far' | 'unknown';
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Create tracker input
 */
export interface CreateTrackerInput {
  name: string;
  type: TrackerType;
  bleDeviceId: string;
  manufacturerId?: string;
  itemId?: string;
  containerId?: string;
  notes?: string;
}

/**
 * Update tracker input
 */
export interface UpdateTrackerInput {
  name?: string;
  type?: TrackerType;
  itemId?: string | null;
  containerId?: string | null;
  notes?: string | null;
}

/**
 * Bluetooth scanning service
 * Handles BLE device discovery and tracker matching
 */
export class BluetoothService {
  constructor(private db: Database) {}

  // ============================================================
  // Tracker CRUD Operations
  // ============================================================

  /**
   * Create a new tracker
   */
  async createTracker(userId: string, input: CreateTrackerInput): Promise<TrackerWithProximity> {
    // Validate that we don't link to both item and container
    if (input.itemId && input.containerId) {
      throw new Error('Tracker can only be linked to an item OR a container, not both');
    }

    // Check for duplicate bleDeviceId for this user
    const existing = await this.db
      .select({ id: trackers.id })
      .from(trackers)
      .where(and(eq(trackers.userId, userId), eq(trackers.bleDeviceId, input.bleDeviceId)));

    if (existing.length > 0) {
      throw new Error('A tracker with this device ID already exists');
    }

    const [tracker] = await this.db
      .insert(trackers)
      .values({
        userId,
        name: input.name,
        type: input.type,
        bleDeviceId: input.bleDeviceId,
        manufacturerId: input.manufacturerId,
        itemId: input.itemId,
        containerId: input.containerId,
        notes: input.notes,
      })
      .returning();

    return this.toTrackerWithProximity(tracker);
  }

  /**
   * Get tracker by ID
   */
  async getTracker(userId: string, trackerId: string): Promise<TrackerWithProximity | null> {
    const [tracker] = await this.db
      .select()
      .from(trackers)
      .where(and(eq(trackers.id, trackerId), eq(trackers.userId, userId)));

    if (!tracker) return null;

    return this.toTrackerWithProximity(tracker);
  }

  /**
   * Get all trackers for a user
   */
  async getTrackers(userId: string): Promise<TrackerWithProximity[]> {
    const results = await this.db
      .select()
      .from(trackers)
      .where(eq(trackers.userId, userId))
      .orderBy(desc(trackers.lastSeenAt));

    return results.map((t) => this.toTrackerWithProximity(t));
  }

  /**
   * Get trackers linked to a specific item
   */
  async getTrackersForItem(userId: string, itemId: string): Promise<TrackerWithProximity[]> {
    const results = await this.db
      .select()
      .from(trackers)
      .where(and(eq(trackers.userId, userId), eq(trackers.itemId, itemId)));

    return results.map((t) => this.toTrackerWithProximity(t));
  }

  /**
   * Get trackers linked to a specific container
   */
  async getTrackersForContainer(
    userId: string,
    containerId: string
  ): Promise<TrackerWithProximity[]> {
    const results = await this.db
      .select()
      .from(trackers)
      .where(and(eq(trackers.userId, userId), eq(trackers.containerId, containerId)));

    return results.map((t) => this.toTrackerWithProximity(t));
  }

  /**
   * Update tracker
   */
  async updateTracker(
    userId: string,
    trackerId: string,
    input: UpdateTrackerInput
  ): Promise<TrackerWithProximity | null> {
    // Validate that we don't link to both item and container
    if (input.itemId && input.containerId) {
      throw new Error('Tracker can only be linked to an item OR a container, not both');
    }

    const [tracker] = await this.db
      .update(trackers)
      .set({
        ...input,
        updatedAt: new Date(),
      })
      .where(and(eq(trackers.id, trackerId), eq(trackers.userId, userId)))
      .returning();

    if (!tracker) return null;

    return this.toTrackerWithProximity(tracker);
  }

  /**
   * Delete tracker
   */
  async deleteTracker(userId: string, trackerId: string): Promise<boolean> {
    const result = await this.db
      .delete(trackers)
      .where(and(eq(trackers.id, trackerId), eq(trackers.userId, userId)))
      .returning({ id: trackers.id });

    return result.length > 0;
  }

  // ============================================================
  // Proximity Updates
  // ============================================================

  /**
   * Update tracker with latest scan results
   */
  async updateTrackerProximity(
    userId: string,
    bleDeviceId: string,
    rssi: number
  ): Promise<TrackerWithProximity | null> {
    const distanceMeters = Math.round(rssiToDistance(rssi));

    const [tracker] = await this.db
      .update(trackers)
      .set({
        lastRssi: rssi,
        lastDistanceMeters: distanceMeters,
        lastSeenAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(trackers.userId, userId), eq(trackers.bleDeviceId, bleDeviceId)))
      .returning();

    if (!tracker) return null;

    return this.toTrackerWithProximity(tracker);
  }

  /**
   * Batch update multiple trackers from scan results
   */
  async batchUpdateProximity(
    userId: string,
    devices: Array<{ bleDeviceId: string; rssi: number }>
  ): Promise<number> {
    let updatedCount = 0;

    for (const device of devices) {
      const result = await this.updateTrackerProximity(userId, device.bleDeviceId, device.rssi);
      if (result) updatedCount++;
    }

    return updatedCount;
  }

  /**
   * Get nearby trackers (seen within the last N minutes)
   */
  async getNearbyTrackers(
    userId: string,
    withinMinutes: number = 5
  ): Promise<TrackerWithProximity[]> {
    const cutoff = new Date(Date.now() - withinMinutes * 60 * 1000);

    const results = await this.db
      .select()
      .from(trackers)
      .where(and(eq(trackers.userId, userId), sql`${trackers.lastSeenAt} >= ${cutoff}`))
      .orderBy(desc(trackers.lastRssi)); // Closest first (highest RSSI)

    return results.map((t) => this.toTrackerWithProximity(t));
  }

  /**
   * Match discovered BLE devices to known trackers
   */
  async matchDevicesToTrackers(
    userId: string,
    devices: BleDevice[]
  ): Promise<MatchedTracker[]> {
    const deviceIds = devices.map((d) => d.deviceId);
    if (deviceIds.length === 0) return [];

    const knownTrackers = await this.db
      .select()
      .from(trackers)
      .where(
        and(
          eq(trackers.userId, userId),
          sql`${trackers.bleDeviceId} = ANY(${deviceIds})`
        )
      );

    const trackerMap = new Map(knownTrackers.map((t) => [t.bleDeviceId, t]));

    const matched: MatchedTracker[] = [];
    for (const device of devices) {
      const tracker = trackerMap.get(device.deviceId);
      if (tracker) {
        matched.push({
          trackerId: tracker.id,
          trackerName: tracker.name,
          trackerType: tracker.type as TrackerType,
          device,
          linkedItemId: tracker.itemId,
          linkedContainerId: tracker.containerId,
        });
      }
    }

    return matched;
  }

  // ============================================================
  // Helper Methods
  // ============================================================

  /**
   * Convert database tracker to TrackerWithProximity
   */
  private toTrackerWithProximity(
    tracker: typeof trackers.$inferSelect
  ): TrackerWithProximity {
    return {
      id: tracker.id,
      name: tracker.name,
      type: tracker.type as TrackerType,
      bleDeviceId: tracker.bleDeviceId,
      itemId: tracker.itemId,
      containerId: tracker.containerId,
      lastRssi: tracker.lastRssi,
      lastDistanceMeters: tracker.lastDistanceMeters,
      lastSeenAt: tracker.lastSeenAt,
      proximity: rssiToProximity(tracker.lastRssi),
      notes: tracker.notes,
      createdAt: tracker.createdAt,
      updatedAt: tracker.updatedAt,
    };
  }
}

// ============================================================
// BLE Scanner (Client-side)
// ============================================================

/**
 * BLE Scanner for client-side use
 * This is a singleton that manages the BLE scanning hardware
 */
export class BleScanner {
  private static instance: BleScanner | null = null;
  private isScanning = false;
  private blePlugin: BlePluginInterface | null = null;

  private constructor() {}

  static getInstance(): BleScanner {
    if (!BleScanner.instance) {
      BleScanner.instance = new BleScanner();
    }
    return BleScanner.instance;
  }

  /**
   * Check if BLE is available on this device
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
   * Request Bluetooth permission from user
   */
  async requestPermission(): Promise<boolean> {
    try {
      const plugin = await this.getPlugin();
      if (!plugin) return false;

      await plugin.requestPermissions();
      return true;
    } catch (error) {
      logError(error, { componentName: 'BluetoothService', userAction: 'requestPermissions' });
      return false;
    }
  }

  /**
   * Scan for nearby BLE devices
   */
  async scan(options: BleScanOptions = {}): Promise<BleScanResult> {
    const startTime = Date.now();
    const duration = options.duration ?? 10000;

    // Check if already scanning
    if (this.isScanning) {
      return {
        success: false,
        error: 'Scan already in progress',
        devices: [],
        durationMs: 0,
        matchedTrackers: [],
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
          matchedTrackers: [],
        };
      }

      // Check if Bluetooth is enabled
      const { enabled } = await plugin.isEnabled();
      if (!enabled) {
        return {
          success: false,
          error: 'Bluetooth is disabled. Please enable Bluetooth in your device settings.',
          devices: [],
          durationMs: Date.now() - startTime,
          matchedTrackers: [],
        };
      }

      this.isScanning = true;
      const devices: BleDevice[] = [];

      // Start scanning with timeout
      await plugin.requestLEScan({
        allowDuplicates: false,
        scanMode: this.getScanMode(options.mode),
      });

      // Listen for discovered devices
      const scanPromise = new Promise<void>((resolve) => {
        const unsubscribe = plugin.addListener('scanResult', (result) => {
          const device = this.parseDevice(result);
          if (device) {
            // Update or add device
            const existingIndex = devices.findIndex((d) => d.deviceId === device.deviceId);
            if (existingIndex >= 0) {
              devices[existingIndex] = device; // Update with latest RSSI
            } else {
              devices.push(device);
            }
          }
        });

        // Stop after duration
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
        matchedTrackers: [], // Caller should match using BluetoothService
      };
    } catch (error) {
      this.isScanning = false;
      const message = error instanceof Error ? error.message : 'Unknown scan error';

      // Check for common error patterns
      if (message.includes('permission') || message.includes('denied')) {
        return {
          success: false,
          error:
            'Bluetooth permission denied. Please allow Bluetooth access to find your trackers.',
          devices: [],
          durationMs: Date.now() - startTime,
          matchedTrackers: [],
        };
      }

      return {
        success: false,
        error: `Scan failed: ${message}`,
        devices: [],
        durationMs: Date.now() - startTime,
        matchedTrackers: [],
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

  private async getPlugin(): Promise<BlePluginInterface | null> {
    if (this.blePlugin) return this.blePlugin;

    try {
      // Dynamic import to avoid SSR issues and gracefully handle missing plugin
      // Uses dynamic path to bypass TypeScript's static module resolution
      const modulePath = '@capacitor-community/bluetooth-le';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const bleModule = await import(/* webpackIgnore: true */ modulePath) as any;
      const BleClient = bleModule.BleClient;
      await BleClient.initialize({ androidNeverForLocation: true });
      this.blePlugin = BleClient as BlePluginInterface;
      return this.blePlugin;
    } catch {
      // Plugin not available (web or native without plugin)
      return null;
    }
  }

  private getScanMode(mode?: ScanMode): number {
    // Android scan mode constants
    switch (mode) {
      case 'low_power':
        return 0; // SCAN_MODE_LOW_POWER
      case 'balanced':
        return 1; // SCAN_MODE_BALANCED
      case 'low_latency':
        return 2; // SCAN_MODE_LOW_LATENCY
      default:
        return 1; // Default to balanced
    }
  }

  private parseDevice(result: ScanResultData): BleDevice | null {
    try {
      const rssi = result.rssi ?? -100;
      const distanceMeters = rssiToDistance(rssi);

      return {
        deviceId: result.device?.deviceId ?? '',
        name: result.device?.name ?? result.localName ?? null,
        rssi,
        distanceMeters,
        proximity: rssiToProximity(rssi),
        manufacturerData: result.manufacturerData
          ? Object.values(result.manufacturerData)[0]
          : undefined,
        serviceUuids: result.uuids,
        discoveredAt: new Date(),
      };
    } catch {
      return null;
    }
  }
}

// ============================================================
// Type Definitions for BLE Plugin
// ============================================================

/**
 * Abstraction of the Capacitor BLE plugin interface
 * This allows mocking in tests
 */
interface BlePluginInterface {
  isEnabled(): Promise<{ enabled: boolean }>;
  requestPermissions(): Promise<void>;
  requestLEScan(options: { allowDuplicates: boolean; scanMode: number }): Promise<void>;
  stopLEScan(): Promise<void>;
  addListener(
    event: 'scanResult',
    callback: (result: ScanResultData) => void
  ): { remove: () => void };
}

interface ScanResultData {
  device?: {
    deviceId: string;
    name?: string;
  };
  localName?: string;
  rssi?: number;
  manufacturerData?: Record<string, string>;
  uuids?: string[];
}

/**
 * Supported tracker types for documentation
 */
export const SUPPORTED_TRACKER_TYPES = [
  { type: TrackerType.AIRTAG, name: 'Apple AirTag', notes: 'Limited BLE visibility on Android' },
  { type: TrackerType.TILE, name: 'Tile', notes: 'Full support' },
  { type: TrackerType.SMARTTAG, name: 'Samsung SmartTag', notes: 'Full support' },
  { type: TrackerType.CHIPOLO, name: 'Chipolo', notes: 'Full support' },
  { type: TrackerType.GENERIC_BLE, name: 'Generic BLE Beacon', notes: 'Basic detection only' },
] as const;
