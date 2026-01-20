import { pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { locations } from './locations';

/**
 * Areas Table (formerly Locations)
 *
 * Fixed areas within locations (rooms, zones, shelves, sections)
 * PRD: "Area — Fixed area within a Location"
 *
 * Examples:
 * - Home: Living Room, Master Bedroom, Garage
 * - Storage Unit: Shelf A, Zone 1, Back Wall
 * - Office: Desk Area, Filing Cabinet
 */
export const areas = pgTable('areas', {
  id: uuid('id').defaultRandom().primaryKey(),
  locationId: uuid('location_id')
    .notNull()
    .references(() => locations.id, { onDelete: 'cascade' }),

  // Basic info
  name: varchar('name', { length: 255 }).notNull(),
  type: varchar('type', { length: 50 }), // 'room', 'zone', 'shelf', 'section'
  description: text('description'),

  // Optional positioning info for visualization
  floor: varchar('floor', { length: 50 }), // '1st Floor', 'Basement', etc.

  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Area type enum for type safety (formerly LocationType)
 */
export const AreaType = {
  ROOM: 'room',
  ZONE: 'zone',
  SHELF: 'shelf',
  SECTION: 'section',
  CLOSET: 'closet',
  GARAGE_BAY: 'garage_bay',
  OTHER: 'other',
} as const;

export type AreaType = (typeof AreaType)[keyof typeof AreaType];

/**
 * TypeScript types inferred from Drizzle schema
 */
export type Area = typeof areas.$inferSelect;
export type NewArea = typeof areas.$inferInsert;
