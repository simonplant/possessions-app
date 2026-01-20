import { pgTable, text, timestamp, uuid, varchar, numeric, date } from 'drizzle-orm/pg-core';

/**
 * Locations Table (formerly Buildings)
 *
 * Unified table for all user locations (homes, storage units, offices, etc.)
 *
 * PRD Requirement: Location → Area → Container → Item hierarchy
 */
export const locations = pgTable('locations', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),

  // Basic info
  name: varchar('name', { length: 255 }).notNull(),
  type: varchar('type', { length: 50 }).notNull(), // 'home', 'storage_unit', 'office'
  address: text('address'),
  notes: text('notes'),

  // Storage unit specific fields (A3-001)
  facilityName: varchar('facility_name', { length: 255 }), // Storage facility company name
  unitNumber: varchar('unit_number', { length: 50 }), // Unit identifier within facility
  accessCode: varchar('access_code', { length: 100 }), // Gate/door access code

  // Storage cost tracking (Phase 3)
  monthlyCost: numeric('monthly_cost', { precision: 10, scale: 2 }),
  costStartDate: date('cost_start_date'),

  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Location type enum for type safety (formerly BuildingType)
 */
export const LocationType = {
  HOME: 'home',
  STORAGE_UNIT: 'storage_unit',
  OFFICE: 'office',
  OTHER: 'other',
} as const;

export type LocationType = (typeof LocationType)[keyof typeof LocationType];

/**
 * TypeScript type inferred from Drizzle schema
 */
export type Location = typeof locations.$inferSelect;
export type NewLocation = typeof locations.$inferInsert;
