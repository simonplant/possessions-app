import { pgTable, text, timestamp, uuid, varchar, numeric, date } from 'drizzle-orm/pg-core';

/**
 * Buildings Table
 *
 * Unified table for all user buildings (homes, storage units, offices, etc.)
 *
 * PRD Requirement: Building → Location → Container → Item hierarchy
 */
export const buildings = pgTable('buildings', {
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
 * Building type enum for type safety
 */
export const BuildingType = {
  HOME: 'home',
  STORAGE_UNIT: 'storage_unit',
  OFFICE: 'office',
  OTHER: 'other',
} as const;

export type BuildingType = (typeof BuildingType)[keyof typeof BuildingType];

/**
 * TypeScript type inferred from Drizzle schema
 */
export type Building = typeof buildings.$inferSelect;
export type NewBuilding = typeof buildings.$inferInsert;
