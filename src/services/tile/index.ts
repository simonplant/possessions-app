/**
 * Tile Service
 *
 * Provides Tile tracker SDK integration for cross-platform tracker support.
 * Tile trackers use both BLE for proximity detection and the Tile Network
 * for cloud-based location when out of Bluetooth range.
 *
 * Features:
 * - OAuth-based Tile account linking
 * - Discover user's linked Tile devices
 * - Associate Tile with containers/items
 * - Show last known location from Tile cloud
 * - Ring action to trigger audible alert
 * - Tile Network features for lost items
 */

import { Database } from '@/db/client';
import { trackers, TrackerType, rssiToProximity } from '@/db/schema/trackers';
import { eq, and, desc, sql } from 'drizzle-orm';
import { logError, logWarning } from '@/lib/error-logger';

/**
 * Tile device from Tile API
 */
export interface TileDevice {
  /** Tile device UUID */
  tileId: string;
  /** User-friendly name */
  name: string;
  /** Tile model type */
  tileType: TileDeviceType;
  /** Firmware version */
  firmwareVersion: string | null;
  /** Battery status */
  batteryStatus: TileBatteryStatus;
  /** Last known location */
  lastKnownLocation: TileLocation | null;
  /** Is device currently in lost mode */
  isLost: boolean;
  /** Is device currently ringing */
  isRinging: boolean;
  /** Last time device was seen */
  lastSeenAt: Date | null;
  /** Bluetooth MAC address for local discovery */
  bleAddress: string | null;
}

/**
 * Tile device types
 */
export type TileDeviceType =
  | 'tile_mate'
  | 'tile_pro'
  | 'tile_slim'
  | 'tile_sticker'
  | 'tile_ultra'
  | 'unknown';

/**
 * Tile battery status
 */
export type TileBatteryStatus = 'ok' | 'low' | 'replace' | 'unknown';

/**
 * Tile location from cloud
 */
export interface TileLocation {
  /** Latitude */
  latitude: number;
  /** Longitude */
  longitude: number;
  /** Accuracy in meters */
  accuracyMeters: number;
  /** When location was recorded */
  recordedAt: Date;
  /** Location source */
  source: 'owner_phone' | 'tile_network' | 'unknown';
}

/**
 * Tile account linking status
 */
export interface TileAccountStatus {
  /** Whether Tile account is linked */
  isLinked: boolean;
  /** Linked Tile email (masked) */
  email: string | null;
  /** When account was linked */
  linkedAt: Date | null;
  /** Number of Tile devices */
  deviceCount: number;
  /** Last sync timestamp */
  lastSyncAt: Date | null;
}

/**
 * Tile OAuth tokens (stored encrypted)
 */
export interface TileTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

/**
 * Ring action result
 */
export interface TileRingResult {
  success: boolean;
  error?: string;
  /** Estimated ring duration in seconds */
  durationSeconds?: number;
}

/**
 * Tile tracker with app data
 */
export interface TileTrackerWithProximity {
  id: string;
  name: string;
  type: TrackerType;
  tileId: string;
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
  /** Tile-specific data */
  tileDevice: TileDevice | null;
}

/**
 * Create Tile tracker input
 */
export interface CreateTileTrackerInput {
  tileId: string;
  name: string;
  bleAddress: string;
  itemId?: string;
  containerId?: string;
  notes?: string;
}

/**
 * Mock Tile API client interface
 * In production, this would use the actual Tile SDK
 */
interface TileApiClient {
  getDevices(): Promise<TileDevice[]>;
  getDevice(tileId: string): Promise<TileDevice | null>;
  ringDevice(tileId: string): Promise<TileRingResult>;
  setLostMode(tileId: string, isLost: boolean): Promise<boolean>;
  getAccountStatus(): Promise<TileAccountStatus>;
}

/**
 * Tile Service
 * Handles Tile tracker integration with database and cloud API
 */
export class TileService {
  private tileClient: TileApiClient | null = null;

  constructor(private db: Database) {}

  // ============================================================
  // Account Linking
  // ============================================================

  /**
   * Get OAuth URL for Tile account linking
   */
  getOAuthUrl(userId: string, redirectUri: string): string {
    // Tile uses OAuth 2.0 for authorization
    const clientId = process.env.TILE_CLIENT_ID;
    if (!clientId) {
      throw new Error('TILE_CLIENT_ID is not configured');
    }

    const state = Buffer.from(JSON.stringify({ userId, timestamp: Date.now() })).toString(
      'base64'
    );

    // Note: This is a mock URL - actual Tile OAuth endpoint would be used in production
    return `https://web-production.tile.com/oauth2/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&state=${state}&scope=read_devices+ring_devices`;
  }

  /**
   * Exchange OAuth code for tokens
   */
  async exchangeOAuthCode(userId: string, _code: string): Promise<boolean> {
    try {
      // In production, this would:
      // 1. Exchange code for tokens with Tile API
      // 2. Store encrypted tokens in database
      // 3. Initialize Tile client with tokens

      const clientId = process.env.TILE_CLIENT_ID;
      const clientSecret = process.env.TILE_CLIENT_SECRET;

      if (!clientId || !clientSecret) {
        logWarning('Tile OAuth not configured', {
          componentName: 'TileService',
          userAction: 'exchangeOAuthCode',
        });
        return false;
      }

      // Mock token exchange - in production this would call Tile API
      // and store tokens securely
      logWarning('Tile OAuth code exchange - mock implementation', {
        componentName: 'TileService',
        userAction: 'exchangeOAuthCode',
        metadata: { userId },
      });

      return true;
    } catch (error) {
      logError(error, {
        componentName: 'TileService',
        userAction: 'exchangeOAuthCode',
        metadata: { userId },
      });
      return false;
    }
  }

  /**
   * Get Tile account status for user
   */
  async getAccountStatus(userId: string): Promise<TileAccountStatus> {
    const client = await this.getTileClient(userId);

    if (!client) {
      return {
        isLinked: false,
        email: null,
        linkedAt: null,
        deviceCount: 0,
        lastSyncAt: null,
      };
    }

    try {
      return await client.getAccountStatus();
    } catch (error) {
      logError(error, {
        componentName: 'TileService',
        userAction: 'getAccountStatus',
        metadata: { userId },
      });

      return {
        isLinked: false,
        email: null,
        linkedAt: null,
        deviceCount: 0,
        lastSyncAt: null,
      };
    }
  }

  /**
   * Unlink Tile account
   */
  async unlinkAccount(userId: string): Promise<boolean> {
    try {
      // In production, this would:
      // 1. Revoke tokens with Tile API
      // 2. Delete stored tokens from database
      // 3. Optionally delete associated trackers

      this.tileClient = null;
      return true;
    } catch (error) {
      logError(error, {
        componentName: 'TileService',
        userAction: 'unlinkAccount',
        metadata: { userId },
      });
      return false;
    }
  }

  // ============================================================
  // Device Discovery
  // ============================================================

  /**
   * Discover user's Tile devices from Tile cloud
   */
  async discoverDevices(userId: string): Promise<TileDevice[]> {
    const client = await this.getTileClient(userId);

    if (!client) {
      return [];
    }

    try {
      return await client.getDevices();
    } catch (error) {
      logError(error, {
        componentName: 'TileService',
        userAction: 'discoverDevices',
        metadata: { userId },
      });
      return [];
    }
  }

  /**
   * Get single Tile device details
   */
  async getDevice(userId: string, tileId: string): Promise<TileDevice | null> {
    const client = await this.getTileClient(userId);

    if (!client) {
      return null;
    }

    try {
      return await client.getDevice(tileId);
    } catch (error) {
      logError(error, {
        componentName: 'TileService',
        userAction: 'getDevice',
        metadata: { userId, tileId },
      });
      return null;
    }
  }

  // ============================================================
  // Tracker CRUD (extends existing tracker system)
  // ============================================================

  /**
   * Create a Tile tracker from a discovered Tile device
   */
  async createTracker(
    userId: string,
    input: CreateTileTrackerInput
  ): Promise<TileTrackerWithProximity> {
    // Validate that we don't link to both item and container
    if (input.itemId && input.containerId) {
      throw new Error('Tracker can only be linked to an item OR a container, not both');
    }

    // Check for duplicate tileId for this user
    const existing = await this.db
      .select({ id: trackers.id })
      .from(trackers)
      .where(
        and(
          eq(trackers.userId, userId),
          eq(trackers.manufacturerId, input.tileId) // Store tileId in manufacturerId
        )
      );

    if (existing.length > 0) {
      throw new Error('This Tile device is already registered');
    }

    // Also check for duplicate bleDeviceId
    const existingBle = await this.db
      .select({ id: trackers.id })
      .from(trackers)
      .where(and(eq(trackers.userId, userId), eq(trackers.bleDeviceId, input.bleAddress)));

    if (existingBle.length > 0) {
      throw new Error('A tracker with this Bluetooth address already exists');
    }

    const [tracker] = await this.db
      .insert(trackers)
      .values({
        userId,
        name: input.name,
        type: TrackerType.TILE,
        bleDeviceId: input.bleAddress,
        manufacturerId: input.tileId, // Store Tile ID for API lookups
        itemId: input.itemId,
        containerId: input.containerId,
        notes: input.notes,
      })
      .returning();

    // Get Tile device data to enrich response
    const tileDevice = await this.getDevice(userId, input.tileId);

    return this.toTileTrackerWithProximity(tracker, tileDevice);
  }

  /**
   * Get all Tile trackers for a user
   */
  async getTileTrackers(userId: string): Promise<TileTrackerWithProximity[]> {
    const results = await this.db
      .select()
      .from(trackers)
      .where(and(eq(trackers.userId, userId), eq(trackers.type, TrackerType.TILE)))
      .orderBy(desc(trackers.lastSeenAt));

    // Fetch Tile device data for each tracker
    const tileDevices = await this.discoverDevices(userId);
    const deviceMap = new Map(tileDevices.map((d) => [d.tileId, d]));

    return results.map((t) => {
      const tileDevice = t.manufacturerId ? deviceMap.get(t.manufacturerId) ?? null : null;
      return this.toTileTrackerWithProximity(t, tileDevice);
    });
  }

  /**
   * Get Tile tracker by ID
   */
  async getTracker(userId: string, trackerId: string): Promise<TileTrackerWithProximity | null> {
    const [tracker] = await this.db
      .select()
      .from(trackers)
      .where(
        and(
          eq(trackers.id, trackerId),
          eq(trackers.userId, userId),
          eq(trackers.type, TrackerType.TILE)
        )
      );

    if (!tracker) return null;

    // Get Tile device data
    const tileDevice = tracker.manufacturerId
      ? await this.getDevice(userId, tracker.manufacturerId)
      : null;

    return this.toTileTrackerWithProximity(tracker, tileDevice);
  }

  /**
   * Get Tile trackers for a specific item
   */
  async getTrackersForItem(userId: string, itemId: string): Promise<TileTrackerWithProximity[]> {
    const results = await this.db
      .select()
      .from(trackers)
      .where(
        and(
          eq(trackers.userId, userId),
          eq(trackers.itemId, itemId),
          eq(trackers.type, TrackerType.TILE)
        )
      );

    // Batch fetch Tile device data
    const tileIds = results.map((t) => t.manufacturerId).filter(Boolean) as string[];
    const tileDevices = await this.discoverDevices(userId);
    const deviceMap = new Map(
      tileDevices.filter((d) => tileIds.includes(d.tileId)).map((d) => [d.tileId, d])
    );

    return results.map((t) => {
      const tileDevice = t.manufacturerId ? deviceMap.get(t.manufacturerId) ?? null : null;
      return this.toTileTrackerWithProximity(t, tileDevice);
    });
  }

  /**
   * Get Tile trackers for a specific container
   */
  async getTrackersForContainer(
    userId: string,
    containerId: string
  ): Promise<TileTrackerWithProximity[]> {
    const results = await this.db
      .select()
      .from(trackers)
      .where(
        and(
          eq(trackers.userId, userId),
          eq(trackers.containerId, containerId),
          eq(trackers.type, TrackerType.TILE)
        )
      );

    // Batch fetch Tile device data
    const tileDevices = await this.discoverDevices(userId);
    const deviceMap = new Map(tileDevices.map((d) => [d.tileId, d]));

    return results.map((t) => {
      const tileDevice = t.manufacturerId ? deviceMap.get(t.manufacturerId) ?? null : null;
      return this.toTileTrackerWithProximity(t, tileDevice);
    });
  }

  /**
   * Update Tile tracker association
   */
  async updateTracker(
    userId: string,
    trackerId: string,
    input: {
      name?: string;
      itemId?: string | null;
      containerId?: string | null;
      notes?: string | null;
    }
  ): Promise<TileTrackerWithProximity | null> {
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
      .where(
        and(
          eq(trackers.id, trackerId),
          eq(trackers.userId, userId),
          eq(trackers.type, TrackerType.TILE)
        )
      )
      .returning();

    if (!tracker) return null;

    const tileDevice = tracker.manufacturerId
      ? await this.getDevice(userId, tracker.manufacturerId)
      : null;

    return this.toTileTrackerWithProximity(tracker, tileDevice);
  }

  /**
   * Delete Tile tracker
   */
  async deleteTracker(userId: string, trackerId: string): Promise<boolean> {
    const result = await this.db
      .delete(trackers)
      .where(
        and(
          eq(trackers.id, trackerId),
          eq(trackers.userId, userId),
          eq(trackers.type, TrackerType.TILE)
        )
      )
      .returning({ id: trackers.id });

    return result.length > 0;
  }

  // ============================================================
  // Tile-Specific Actions
  // ============================================================

  /**
   * Ring a Tile device to find it
   */
  async ringDevice(userId: string, trackerId: string): Promise<TileRingResult> {
    const tracker = await this.getTracker(userId, trackerId);

    if (!tracker) {
      return { success: false, error: 'Tracker not found' };
    }

    if (!tracker.tileDevice) {
      return { success: false, error: 'Tile device not available' };
    }

    const client = await this.getTileClient(userId);
    if (!client) {
      return { success: false, error: 'Tile account not linked' };
    }

    try {
      return await client.ringDevice(tracker.tileDevice.tileId);
    } catch (error) {
      logError(error, {
        componentName: 'TileService',
        userAction: 'ringDevice',
        metadata: { userId, trackerId },
      });
      return { success: false, error: 'Failed to ring device' };
    }
  }

  /**
   * Set lost mode on a Tile device
   * Enables Tile Network to help find the device
   */
  async setLostMode(userId: string, trackerId: string, isLost: boolean): Promise<boolean> {
    const tracker = await this.getTracker(userId, trackerId);

    if (!tracker?.tileDevice) {
      return false;
    }

    const client = await this.getTileClient(userId);
    if (!client) {
      return false;
    }

    try {
      return await client.setLostMode(tracker.tileDevice.tileId, isLost);
    } catch (error) {
      logError(error, {
        componentName: 'TileService',
        userAction: 'setLostMode',
        metadata: { userId, trackerId, isLost },
      });
      return false;
    }
  }

  /**
   * Get last known location for a Tile tracker
   */
  async getLastKnownLocation(userId: string, trackerId: string): Promise<TileLocation | null> {
    const tracker = await this.getTracker(userId, trackerId);

    if (!tracker?.tileDevice?.lastKnownLocation) {
      return null;
    }

    return tracker.tileDevice.lastKnownLocation;
  }

  /**
   * Update tracker proximity from local BLE scan
   */
  async updateProximityFromScan(
    userId: string,
    bleDeviceId: string,
    rssi: number
  ): Promise<TileTrackerWithProximity | null> {
    const distanceMeters = this.rssiToDistance(rssi);

    const [tracker] = await this.db
      .update(trackers)
      .set({
        lastRssi: rssi,
        lastDistanceMeters: Math.round(distanceMeters),
        lastSeenAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(trackers.userId, userId),
          eq(trackers.bleDeviceId, bleDeviceId),
          eq(trackers.type, TrackerType.TILE)
        )
      )
      .returning();

    if (!tracker) return null;

    const tileDevice = tracker.manufacturerId
      ? await this.getDevice(userId, tracker.manufacturerId)
      : null;

    return this.toTileTrackerWithProximity(tracker, tileDevice);
  }

  /**
   * Sync Tile devices from cloud and update local database
   */
  async syncDevices(userId: string): Promise<number> {
    const tileDevices = await this.discoverDevices(userId);
    if (tileDevices.length === 0) {
      return 0;
    }

    // Get existing Tile trackers
    const existingTrackers = await this.db
      .select()
      .from(trackers)
      .where(and(eq(trackers.userId, userId), eq(trackers.type, TrackerType.TILE)));

    const existingTileIds = new Set(existingTrackers.map((t) => t.manufacturerId));
    let synced = 0;

    // Update last seen for devices that have cloud location
    for (const device of tileDevices) {
      if (!existingTileIds.has(device.tileId)) continue;

      if (device.lastSeenAt) {
        await this.db
          .update(trackers)
          .set({
            lastSeenAt: device.lastSeenAt,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(trackers.userId, userId),
              eq(trackers.manufacturerId, device.tileId),
              // Only update if cloud data is newer
              sql`${trackers.lastSeenAt} IS NULL OR ${trackers.lastSeenAt} < ${device.lastSeenAt}`
            )
          );
        synced++;
      }
    }

    return synced;
  }

  // ============================================================
  // Helper Methods
  // ============================================================

  /**
   * Convert RSSI to estimated distance in meters
   */
  private rssiToDistance(rssi: number): number {
    if (rssi >= 0) return 0;

    // Tile devices typically have different power characteristics
    const txPower = -55; // Tile's typical TX power at 1m
    const n = 2.5; // Path loss exponent

    const distance = Math.pow(10, (txPower - rssi) / (10 * n));
    return Math.round(distance * 100) / 100;
  }

  /**
   * Convert database tracker to TileTrackerWithProximity
   */
  private toTileTrackerWithProximity(
    tracker: typeof trackers.$inferSelect,
    tileDevice: TileDevice | null
  ): TileTrackerWithProximity {
    return {
      id: tracker.id,
      name: tracker.name,
      type: tracker.type as TrackerType,
      tileId: tracker.manufacturerId ?? '',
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
      tileDevice,
    };
  }

  /**
   * Get Tile API client for user
   * Returns null if Tile account is not linked
   */
  private async getTileClient(userId: string): Promise<TileApiClient | null> {
    // In production, this would:
    // 1. Check if user has linked Tile account
    // 2. Get stored (encrypted) OAuth tokens
    // 3. Refresh tokens if expired
    // 4. Initialize Tile SDK client with valid tokens

    // For now, return a mock client for development/testing
    if (this.tileClient) {
      return this.tileClient;
    }

    // Check for Tile API credentials
    const clientId = process.env.TILE_CLIENT_ID;
    if (!clientId) {
      logWarning('Tile API not configured', {
        componentName: 'TileService',
        userAction: 'getTileClient',
        metadata: { userId },
      });
      return null;
    }

    // Return mock client - in production this would be initialized with real tokens
    this.tileClient = this.createMockClient();
    return this.tileClient;
  }

  /**
   * Create mock Tile API client for development
   */
  private createMockClient(): TileApiClient {
    return {
      async getDevices(): Promise<TileDevice[]> {
        // Mock implementation - returns empty array
        // In production, this would call Tile API
        return [];
      },

      async getDevice(_tileId: string): Promise<TileDevice | null> {
        // Mock implementation
        return null;
      },

      async ringDevice(_tileId: string): Promise<TileRingResult> {
        // Mock implementation - simulates success
        return { success: true, durationSeconds: 10 };
      },

      async setLostMode(_tileId: string, _isLost: boolean): Promise<boolean> {
        // Mock implementation
        return true;
      },

      async getAccountStatus(): Promise<TileAccountStatus> {
        // Mock implementation - returns unlinked status
        return {
          isLinked: false,
          email: null,
          linkedAt: null,
          deviceCount: 0,
          lastSyncAt: null,
        };
      },
    };
  }
}

/**
 * Singleton instance accessor
 */
let tileServiceInstance: TileService | null = null;

export function getTileService(db: Database): TileService {
  if (!tileServiceInstance) {
    tileServiceInstance = new TileService(db);
  }
  return tileServiceInstance;
}
