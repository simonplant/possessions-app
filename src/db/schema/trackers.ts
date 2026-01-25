import {
  pgTable,
  uuid,
  text,
  varchar,
  integer,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { users } from './users';
import { items } from './items';
import { containers } from './containers';

/**
 * Bluetooth Tracker Types
 * Supported tracker protocols/manufacturers
 */
export const TrackerType = {
  /** Apple AirTag */
  AIRTAG: 'airtag',
  /** Tile tracker */
  TILE: 'tile',
  /** Samsung SmartTag */
  SMARTTAG: 'smarttag',
  /** Chipolo tracker */
  CHIPOLO: 'chipolo',
  /** Generic BLE beacon */
  GENERIC_BLE: 'generic_ble',
  /** Unknown/unidentified tracker */
  UNKNOWN: 'unknown',
} as const;

export type TrackerType = (typeof TrackerType)[keyof typeof TrackerType];

/**
 * Battery Status Categories
 * Standardized battery levels across tracker types
 */
export const BatteryStatus = {
  /** Battery is healthy (above 50%) */
  OK: 'ok',
  /** Battery is getting low (20-50%) */
  LOW: 'low',
  /** Battery needs replacement (below 20%) */
  CRITICAL: 'critical',
  /** Battery status unknown */
  UNKNOWN: 'unknown',
} as const;

export type BatteryStatus = (typeof BatteryStatus)[keyof typeof BatteryStatus];

/**
 * Battery threshold constants
 */
export const BATTERY_THRESHOLD = {
  /** Below this percentage triggers a low battery alert */
  LOW: 20,
  /** Below this percentage is critical */
  CRITICAL: 10,
  /** Days before dismissed alert reappears */
  REAPPEAR_DAYS: 7,
} as const;

/**
 * Trackers Table
 *
 * Stores Bluetooth Low Energy (BLE) trackers that can be linked to
 * items or containers for proximity-based finding.
 *
 * Key features:
 * - Links to either an item OR a container (not both)
 * - Stores BLE device identifier (MAC address or UUID)
 * - Tracks last seen signal strength (RSSI) for proximity
 * - Records when tracker was last detected
 *
 * Examples:
 * - AirTag linked to Suitcase container
 * - Tile tracker on car keys (item)
 * - Generic BLE beacon on storage box
 */
export const trackers = pgTable(
  'trackers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // Tracker identification
    name: varchar('name', { length: 255 }).notNull(), // "AirTag - Suitcase", "Tile - Keys"
    type: varchar('type', { length: 50 }).$type<TrackerType>().notNull().default('unknown'),

    // BLE device identifiers
    /** Bluetooth device ID (MAC address or service UUID) */
    bleDeviceId: varchar('ble_device_id', { length: 100 }).notNull(),
    /** Manufacturer-specific identifier if available */
    manufacturerId: varchar('manufacturer_id', { length: 100 }),

    // Linked entity (either item OR container, not both)
    /** Item this tracker is attached to */
    itemId: uuid('item_id').references(() => items.id, { onDelete: 'set null' }),
    /** Container this tracker is attached to */
    containerId: uuid('container_id').references(() => containers.id, { onDelete: 'set null' }),

    // Last detection info
    /** Last recorded RSSI signal strength (-100 to 0, closer to 0 = stronger) */
    lastRssi: integer('last_rssi'),
    /** Estimated distance in meters based on RSSI */
    lastDistanceMeters: integer('last_distance_meters'),
    /** When the tracker was last detected */
    lastSeenAt: timestamp('last_seen_at'),

    // Battery status
    /** Battery level percentage (0-100) or null if unknown */
    batteryLevel: integer('battery_level'),
    /** Battery status category */
    batteryStatus: varchar('battery_status', { length: 20 }).$type<BatteryStatus>(),
    /** When battery was last checked */
    batteryLastCheckedAt: timestamp('battery_last_checked_at'),
    /** When low battery alert was dismissed (reappears after 7 days) */
    batteryAlertDismissedAt: timestamp('battery_alert_dismissed_at'),

    // Additional metadata
    notes: text('notes'),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    // Performance indexes
    userIdIdx: index('trackers_user_id_idx').on(table.userId),
    bleDeviceIdIdx: index('trackers_ble_device_id_idx').on(table.bleDeviceId),
    itemIdIdx: index('trackers_item_id_idx').on(table.itemId),
    containerIdIdx: index('trackers_container_id_idx').on(table.containerId),
    lastSeenAtIdx: index('trackers_last_seen_at_idx').on(table.lastSeenAt),
    batteryStatusIdx: index('trackers_battery_status_idx').on(table.batteryStatus),
  })
);

/**
 * TypeScript types inferred from Drizzle schema
 */
export type Tracker = typeof trackers.$inferSelect;
export type NewTracker = typeof trackers.$inferInsert;

/**
 * Proximity distance thresholds (in meters)
 * Used to categorize how close a tracker is
 */
export const ProximityThreshold = {
  /** Very close - within 1 meter */
  IMMEDIATE: 1,
  /** Nearby - within 5 meters */
  NEAR: 5,
  /** Same room - within 10 meters */
  MEDIUM: 10,
  /** Far but detectable - beyond 10 meters */
  FAR: Infinity,
} as const;

/**
 * Proximity category based on RSSI signal strength
 */
export type ProximityCategory = 'immediate' | 'near' | 'medium' | 'far' | 'unknown';

/**
 * Convert RSSI to estimated distance in meters
 * Using log-distance path loss model with typical indoor parameters
 *
 * @param rssi - Signal strength in dBm (-100 to 0)
 * @returns Estimated distance in meters
 */
export function rssiToDistance(rssi: number): number {
  if (rssi >= 0) return 0;

  // Constants for indoor BLE signal propagation
  // Measured power at 1 meter (typical for BLE)
  const txPower = -59;
  // Path loss exponent (2-4 for indoor, 2.7 is typical)
  const n = 2.7;

  const distance = Math.pow(10, (txPower - rssi) / (10 * n));
  return Math.round(distance * 100) / 100; // Round to 2 decimal places
}

/**
 * Get proximity category from RSSI value
 *
 * @param rssi - Signal strength in dBm
 * @returns Proximity category
 */
export function rssiToProximity(rssi: number | null): ProximityCategory {
  if (rssi === null) return 'unknown';

  // RSSI thresholds based on typical BLE behavior:
  // -30 to -60: Very close (immediate)
  // -60 to -70: Near
  // -70 to -80: Medium distance
  // -80 to -100: Far
  if (rssi >= -55) return 'immediate';
  if (rssi >= -70) return 'near';
  if (rssi >= -85) return 'medium';
  return 'far';
}
