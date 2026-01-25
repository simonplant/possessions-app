/**
 * Tracker Battery Service
 *
 * Manages battery status polling and alerts for Bluetooth trackers.
 *
 * Features:
 * - Poll battery status from tracker SDKs (AirTag/Tile)
 * - Store battery level and status per tracker
 * - Identify trackers with low battery (below 20%)
 * - Provide battery replacement guide links
 *
 * PROMPT-004: Tracker battery alerts
 */

import { Database } from '@/db/client';
import {
  trackers,
  BatteryStatus,
  BATTERY_THRESHOLD,
  TrackerType,
} from '@/db/schema/trackers';
import { items, containers } from '@/db/schema';
import { eq, and, or, lt, isNull } from 'drizzle-orm';
import { logError, logWarning } from '@/lib/error-logger';

/**
 * Tracker with battery information
 */
export interface TrackerWithBattery {
  id: string;
  name: string;
  type: TrackerType;
  batteryLevel: number | null;
  batteryStatus: BatteryStatus | null;
  batteryLastCheckedAt: Date | null;
  batteryAlertDismissedAt: Date | null;
  itemId: string | null;
  containerId: string | null;
  itemName: string | null;
  containerName: string | null;
}

/**
 * Low battery tracker for alerts
 */
export interface LowBatteryTracker {
  trackerId: string;
  trackerName: string;
  trackerType: TrackerType;
  batteryLevel: number | null;
  batteryStatus: BatteryStatus;
  linkedItemId: string | null;
  linkedItemName: string | null;
  linkedContainerId: string | null;
  linkedContainerName: string | null;
  batteryReplacementUrl: string | null;
}

/**
 * Battery update input from SDK
 */
export interface BatteryUpdateInput {
  bleDeviceId: string;
  batteryLevel: number | null;
  batteryStatus?: BatteryStatus;
}

/**
 * Battery replacement guide URLs by tracker type
 */
export const BATTERY_REPLACEMENT_GUIDES: Record<TrackerType, string | null> = {
  airtag: 'https://support.apple.com/en-us/HT211670',
  tile: 'https://www.tile.com/support/en-us/replace-battery',
  smarttag: 'https://www.samsung.com/us/support/answer/ANS00086025/',
  chipolo: 'https://support.chipolo.net/hc/en-us/articles/360000695897',
  generic_ble: null,
  unknown: null,
};

/**
 * Tracker Battery Service
 */
export class TrackerBatteryService {
  constructor(private db: Database) {}

  /**
   * Get all trackers with their battery status
   */
  async getTrackersWithBattery(userId: string): Promise<TrackerWithBattery[]> {
    const results = await this.db
      .select({
        id: trackers.id,
        name: trackers.name,
        type: trackers.type,
        batteryLevel: trackers.batteryLevel,
        batteryStatus: trackers.batteryStatus,
        batteryLastCheckedAt: trackers.batteryLastCheckedAt,
        batteryAlertDismissedAt: trackers.batteryAlertDismissedAt,
        itemId: trackers.itemId,
        containerId: trackers.containerId,
      })
      .from(trackers)
      .where(eq(trackers.userId, userId));

    // Enrich with item/container names
    const enriched: TrackerWithBattery[] = [];

    for (const tracker of results) {
      let itemName: string | null = null;
      let containerName: string | null = null;

      if (tracker.itemId) {
        const [item] = await this.db
          .select({ name: items.name })
          .from(items)
          .where(eq(items.id, tracker.itemId));
        itemName = item?.name ?? null;
      }

      if (tracker.containerId) {
        const [container] = await this.db
          .select({ name: containers.name })
          .from(containers)
          .where(eq(containers.id, tracker.containerId));
        containerName = container?.name ?? null;
      }

      enriched.push({
        id: tracker.id,
        name: tracker.name,
        type: tracker.type as TrackerType,
        batteryLevel: tracker.batteryLevel,
        batteryStatus: tracker.batteryStatus as BatteryStatus | null,
        batteryLastCheckedAt: tracker.batteryLastCheckedAt,
        batteryAlertDismissedAt: tracker.batteryAlertDismissedAt,
        itemId: tracker.itemId,
        containerId: tracker.containerId,
        itemName,
        containerName,
      });
    }

    return enriched;
  }

  /**
   * Get trackers with low battery that need alerts
   * Only returns trackers where:
   * - Battery is below 20%
   * - Alert hasn't been dismissed in the last 7 days
   */
  async getLowBatteryTrackers(userId: string): Promise<LowBatteryTracker[]> {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - BATTERY_THRESHOLD.REAPPEAR_DAYS);

    const results = await this.db
      .select({
        id: trackers.id,
        name: trackers.name,
        type: trackers.type,
        batteryLevel: trackers.batteryLevel,
        batteryStatus: trackers.batteryStatus,
        itemId: trackers.itemId,
        containerId: trackers.containerId,
        batteryAlertDismissedAt: trackers.batteryAlertDismissedAt,
      })
      .from(trackers)
      .where(
        and(
          eq(trackers.userId, userId),
          or(
            // Battery level is below threshold
            lt(trackers.batteryLevel, BATTERY_THRESHOLD.LOW),
            // Or battery status is explicitly low/critical
            eq(trackers.batteryStatus, BatteryStatus.LOW),
            eq(trackers.batteryStatus, BatteryStatus.CRITICAL)
          ),
          // Alert not dismissed, or dismissed more than 7 days ago
          or(
            isNull(trackers.batteryAlertDismissedAt),
            lt(trackers.batteryAlertDismissedAt, sevenDaysAgo)
          )
        )
      );

    // Enrich with item/container names
    const lowBatteryTrackers: LowBatteryTracker[] = [];

    for (const tracker of results) {
      let itemName: string | null = null;
      let containerName: string | null = null;

      if (tracker.itemId) {
        const [item] = await this.db
          .select({ name: items.name })
          .from(items)
          .where(eq(items.id, tracker.itemId));
        itemName = item?.name ?? null;
      }

      if (tracker.containerId) {
        const [container] = await this.db
          .select({ name: containers.name })
          .from(containers)
          .where(eq(containers.id, tracker.containerId));
        containerName = container?.name ?? null;
      }

      const trackerType = tracker.type as TrackerType;
      const batteryStatus = this.determineBatteryStatus(
        tracker.batteryLevel,
        tracker.batteryStatus as BatteryStatus | null
      );

      lowBatteryTrackers.push({
        trackerId: tracker.id,
        trackerName: tracker.name,
        trackerType,
        batteryLevel: tracker.batteryLevel,
        batteryStatus,
        linkedItemId: tracker.itemId,
        linkedItemName: itemName,
        linkedContainerId: tracker.containerId,
        linkedContainerName: containerName,
        batteryReplacementUrl: BATTERY_REPLACEMENT_GUIDES[trackerType],
      });
    }

    return lowBatteryTrackers;
  }

  /**
   * Update battery status for a tracker from SDK data
   */
  async updateBatteryStatus(
    userId: string,
    trackerId: string,
    batteryLevel: number | null,
    batteryStatus?: BatteryStatus
  ): Promise<TrackerWithBattery | null> {
    const computedStatus = batteryStatus ?? this.levelToStatus(batteryLevel);

    const [updated] = await this.db
      .update(trackers)
      .set({
        batteryLevel,
        batteryStatus: computedStatus,
        batteryLastCheckedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(trackers.id, trackerId), eq(trackers.userId, userId)))
      .returning();

    if (!updated) return null;

    // Get linked item/container names
    let itemName: string | null = null;
    let containerName: string | null = null;

    if (updated.itemId) {
      const [item] = await this.db
        .select({ name: items.name })
        .from(items)
        .where(eq(items.id, updated.itemId));
      itemName = item?.name ?? null;
    }

    if (updated.containerId) {
      const [container] = await this.db
        .select({ name: containers.name })
        .from(containers)
        .where(eq(containers.id, updated.containerId));
      containerName = container?.name ?? null;
    }

    return {
      id: updated.id,
      name: updated.name,
      type: updated.type as TrackerType,
      batteryLevel: updated.batteryLevel,
      batteryStatus: updated.batteryStatus as BatteryStatus | null,
      batteryLastCheckedAt: updated.batteryLastCheckedAt,
      batteryAlertDismissedAt: updated.batteryAlertDismissedAt,
      itemId: updated.itemId,
      containerId: updated.containerId,
      itemName,
      containerName,
    };
  }

  /**
   * Batch update battery status from SDK scan
   */
  async batchUpdateBatteryStatus(
    userId: string,
    updates: BatteryUpdateInput[]
  ): Promise<number> {
    let updatedCount = 0;

    for (const update of updates) {
      try {
        const computedStatus = update.batteryStatus ?? this.levelToStatus(update.batteryLevel);

        const result = await this.db
          .update(trackers)
          .set({
            batteryLevel: update.batteryLevel,
            batteryStatus: computedStatus,
            batteryLastCheckedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(
            and(eq(trackers.userId, userId), eq(trackers.bleDeviceId, update.bleDeviceId))
          )
          .returning({ id: trackers.id });

        if (result.length > 0) {
          updatedCount++;
        }
      } catch (_error) {
        logWarning('Failed to update battery status for tracker', {
          componentName: 'TrackerBatteryService',
          userAction: 'batchUpdateBatteryStatus',
          metadata: { bleDeviceId: update.bleDeviceId },
        });
      }
    }

    return updatedCount;
  }

  /**
   * Dismiss low battery alert for a tracker
   * Alert will reappear after 7 days if battery is still low
   */
  async dismissBatteryAlert(userId: string, trackerId: string): Promise<boolean> {
    const result = await this.db
      .update(trackers)
      .set({
        batteryAlertDismissedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(trackers.id, trackerId), eq(trackers.userId, userId)))
      .returning({ id: trackers.id });

    return result.length > 0;
  }

  /**
   * Get battery status for a specific tracker
   */
  async getTrackerBattery(
    userId: string,
    trackerId: string
  ): Promise<TrackerWithBattery | null> {
    const [tracker] = await this.db
      .select({
        id: trackers.id,
        name: trackers.name,
        type: trackers.type,
        batteryLevel: trackers.batteryLevel,
        batteryStatus: trackers.batteryStatus,
        batteryLastCheckedAt: trackers.batteryLastCheckedAt,
        batteryAlertDismissedAt: trackers.batteryAlertDismissedAt,
        itemId: trackers.itemId,
        containerId: trackers.containerId,
      })
      .from(trackers)
      .where(and(eq(trackers.id, trackerId), eq(trackers.userId, userId)));

    if (!tracker) return null;

    let itemName: string | null = null;
    let containerName: string | null = null;

    if (tracker.itemId) {
      const [item] = await this.db
        .select({ name: items.name })
        .from(items)
        .where(eq(items.id, tracker.itemId));
      itemName = item?.name ?? null;
    }

    if (tracker.containerId) {
      const [container] = await this.db
        .select({ name: containers.name })
        .from(containers)
        .where(eq(containers.id, tracker.containerId));
      containerName = container?.name ?? null;
    }

    return {
      id: tracker.id,
      name: tracker.name,
      type: tracker.type as TrackerType,
      batteryLevel: tracker.batteryLevel,
      batteryStatus: tracker.batteryStatus as BatteryStatus | null,
      batteryLastCheckedAt: tracker.batteryLastCheckedAt,
      batteryAlertDismissedAt: tracker.batteryAlertDismissedAt,
      itemId: tracker.itemId,
      containerId: tracker.containerId,
      itemName,
      containerName,
    };
  }

  /**
   * Poll battery status from tracker SDK
   * This is called on app open to refresh battery data
   */
  async pollBatteryFromSdk(userId: string): Promise<void> {
    try {
      // Get all trackers for this user
      const userTrackers = await this.db
        .select({
          id: trackers.id,
          type: trackers.type,
          manufacturerId: trackers.manufacturerId,
          bleDeviceId: trackers.bleDeviceId,
        })
        .from(trackers)
        .where(eq(trackers.userId, userId));

      // Group by type for SDK-specific polling
      const tileTrackers = userTrackers.filter((t) => t.type === TrackerType.TILE);
      const airtagTrackers = userTrackers.filter((t) => t.type === TrackerType.AIRTAG);

      // Poll Tile trackers via Tile API
      if (tileTrackers.length > 0) {
        await this.pollTileBattery(userId, tileTrackers);
      }

      // Note: AirTag battery is not directly accessible via API
      // It's provided through FindMy when the user scans nearby
      // For now, we rely on BLE manufacturer data if available
      if (airtagTrackers.length > 0) {
        // AirTag battery polling is handled via BLE scan results
        // The battery level is included in the manufacturer data
        logWarning('AirTag battery polling requires BLE scan', {
          componentName: 'TrackerBatteryService',
          userAction: 'pollBatteryFromSdk',
          metadata: { airtagCount: airtagTrackers.length },
        });
      }
    } catch (error) {
      logError(error, {
        componentName: 'TrackerBatteryService',
        userAction: 'pollBatteryFromSdk',
        metadata: { userId },
      });
    }
  }

  // ============================================================
  // Private Helper Methods
  // ============================================================

  /**
   * Convert battery level percentage to status category
   */
  private levelToStatus(level: number | null): BatteryStatus {
    if (level === null) return BatteryStatus.UNKNOWN;
    if (level < BATTERY_THRESHOLD.CRITICAL) return BatteryStatus.CRITICAL;
    if (level < BATTERY_THRESHOLD.LOW) return BatteryStatus.LOW;
    return BatteryStatus.OK;
  }

  /**
   * Determine final battery status from level and explicit status
   */
  private determineBatteryStatus(
    level: number | null,
    explicitStatus: BatteryStatus | null
  ): BatteryStatus {
    // Explicit status from SDK takes precedence
    if (explicitStatus && explicitStatus !== BatteryStatus.UNKNOWN) {
      return explicitStatus;
    }
    // Fall back to computed status from level
    return this.levelToStatus(level);
  }

  /**
   * Poll Tile tracker battery via Tile API
   */
  private async pollTileBattery(
    userId: string,
    tileTrackers: Array<{ id: string; manufacturerId: string | null }>
  ): Promise<void> {
    // Note: In production, this would use the TileService to fetch
    // battery status from the Tile cloud API
    // For now, this is a placeholder that will be connected to TileService

    try {
      // Dynamic import to avoid circular dependencies
      const { getTileService } = await import('@/services/tile');
      const { db } = await import('@/db/client');

      const tileService = getTileService(db);

      // Discover devices from Tile cloud
      const tileDevices = await tileService.discoverDevices(userId);

      // Map battery status from Tile API
      for (const tracker of tileTrackers) {
        if (!tracker.manufacturerId) continue;

        const tileDevice = tileDevices.find((d) => d.tileId === tracker.manufacturerId);
        if (!tileDevice) continue;

        // Map Tile battery status to our status
        let batteryStatus: BatteryStatus;
        switch (tileDevice.batteryStatus) {
          case 'ok':
            batteryStatus = BatteryStatus.OK;
            break;
          case 'low':
            batteryStatus = BatteryStatus.LOW;
            break;
          case 'replace':
            batteryStatus = BatteryStatus.CRITICAL;
            break;
          default:
            batteryStatus = BatteryStatus.UNKNOWN;
        }

        // Tile doesn't provide exact percentage, estimate from status
        let batteryLevel: number | null = null;
        switch (batteryStatus) {
          case BatteryStatus.OK:
            batteryLevel = 75; // Estimate
            break;
          case BatteryStatus.LOW:
            batteryLevel = 15; // Estimate
            break;
          case BatteryStatus.CRITICAL:
            batteryLevel = 5; // Estimate
            break;
        }

        await this.updateBatteryStatus(userId, tracker.id, batteryLevel, batteryStatus);
      }
    } catch (_error) {
      logWarning('Failed to poll Tile battery status', {
        componentName: 'TrackerBatteryService',
        userAction: 'pollTileBattery',
        metadata: { userId, trackerCount: tileTrackers.length },
      });
    }
  }
}

/**
 * Singleton instance accessor
 */
let trackerBatteryServiceInstance: TrackerBatteryService | null = null;

export function getTrackerBatteryService(db: Database): TrackerBatteryService {
  if (!trackerBatteryServiceInstance) {
    trackerBatteryServiceInstance = new TrackerBatteryService(db);
  }
  return trackerBatteryServiceInstance;
}
