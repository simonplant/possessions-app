import { pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { properties } from './properties';

/**
 * Locations Table
 *
 * Fixed areas within properties (rooms, zones, shelves, sections)
 * PRD: "Location — Fixed area within a Property"
 *
 * Examples:
 * - Home: Living Room, Master Bedroom, Garage
 * - Storage Unit: Shelf A, Zone 1, Back Wall
 * - Office: Desk Area, Filing Cabinet
 */
export const locations = pgTable('locations', {
  id: uuid('id').defaultRandom().primaryKey(),
  propertyId: uuid('property_id')
    .notNull()
    .references(() => properties.id, { onDelete: 'cascade' }),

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
 * Location type enum for type safety
 */
export const LocationType = {
  ROOM: 'room',
  ZONE: 'zone',
  SHELF: 'shelf',
  SECTION: 'section',
  CLOSET: 'closet',
  GARAGE_BAY: 'garage_bay',
  OTHER: 'other',
} as const;

export type LocationType = (typeof LocationType)[keyof typeof LocationType];

/**
 * TypeScript types inferred from Drizzle schema
 */
export type Location = typeof locations.$inferSelect;
export type NewLocation = typeof locations.$inferInsert;
