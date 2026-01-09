import { pgTable, text, timestamp, uuid, varchar, boolean, index } from 'drizzle-orm/pg-core';
import { properties } from './properties';
import { locations } from './locations';

/**
 * Containers Table
 *
 * Movable units that can contain items (boxes, suitcases, bins, etc.)
 * PRD: "Container — Movable unit" that can relocate between Properties/Locations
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
    currentPropertyId: uuid('current_property_id').references(() => properties.id, {
      onDelete: 'set null',
    }),
    currentLocationId: uuid('current_location_id').references(() => locations.id, {
      onDelete: 'set null',
    }),

    // Label/QR code for physical tracking
    label: text('label'), // QR code data or barcode number
    externalId: varchar('external_id', { length: 100 }), // External system reference

    // State tracking
    isSealed: boolean('is_sealed').default(false).notNull(), // Packed and sealed for moving
    isPacked: boolean('is_packed').default(false).notNull(), // Contains packed items

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    // Performance indexes for common queries
    userIdIdx: index('containers_user_id_idx').on(table.userId),
    propertyIdx: index('containers_property_id_idx').on(table.currentPropertyId),
    locationIdx: index('containers_location_id_idx').on(table.currentLocationId),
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
