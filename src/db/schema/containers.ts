import { pgTable, text, timestamp, uuid, varchar, boolean, index } from 'drizzle-orm/pg-core';
import { buildings } from './buildings';
import { locations } from './locations';

/**
 * Containers Table
 *
 * Movable units that can contain items (boxes, suitcases, bins, etc.)
 * PRD: "Container — Movable unit" that can relocate between Buildings/Locations
 *
 * Key difference from old schema:
 * - Old: boxes locked to storageUnits only
 * - New: containers can exist anywhere and move freely
 *
 * Examples:
 * - Box 12 (currently in Storage Unit → Shelf A)
 * - Suitcase (currently in Home → Bedroom Closet)
 * - Tool Box (currently in Garage)
 */
export const containers = pgTable(
  'containers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id').notNull(),

    // Basic info
    name: varchar('name', { length: 255 }).notNull(), // "Box 12", "Winter Clothes Bin"
    type: varchar('type', { length: 50 }), // 'box', 'suitcase', 'bin', 'tote'
    description: text('description'),

    // Current location tracking (nullable - container can be "unknown location")
    currentBuildingId: uuid('current_building_id').references(() => buildings.id, {
      onDelete: 'set null',
    }),
    currentLocationId: uuid('current_location_id').references(() => locations.id, {
      onDelete: 'set null',
    }),

    // Label/QR code for physical tracking
    label: text('label'), // QR code data or barcode number
    externalId: varchar('external_id', { length: 100 }), // External system reference

    // NFC tag for tap-to-identify
    nfcTagId: varchar('nfc_tag_id', { length: 100 }), // NFC tag serial number / NDEF payload

    // State tracking
    isSealed: boolean('is_sealed').default(false).notNull(), // Packed and sealed for moving
    isPacked: boolean('is_packed').default(false).notNull(), // Contains packed items

    // External photo (captured when sealing, shows exterior/label for identification)
    externalPhotoUrl: text('external_photo_url'),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    // Performance indexes for common queries
    userIdIdx: index('containers_user_id_idx').on(table.userId),
    buildingIdx: index('containers_building_id_idx').on(table.currentBuildingId),
    locationIdx: index('containers_location_id_idx').on(table.currentLocationId),
    nfcTagIdIdx: index('containers_nfc_tag_id_idx').on(table.nfcTagId),
  })
);

/**
 * Container type enum for type safety
 */
export const ContainerType = {
  BOX: 'box',
  SUITCASE: 'suitcase',
  BIN: 'bin',
  TOTE: 'tote',
  CRATE: 'crate',
  BAG: 'bag',
  TRUNK: 'trunk',
  OTHER: 'other',
} as const;

export type ContainerType = (typeof ContainerType)[keyof typeof ContainerType];

/**
 * TypeScript types inferred from Drizzle schema
 */
export type Container = typeof containers.$inferSelect;
export type NewContainer = typeof containers.$inferInsert;
