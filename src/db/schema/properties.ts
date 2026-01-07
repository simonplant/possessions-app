import { pgTable, text, timestamp, uuid, varchar, numeric, date } from 'drizzle-orm/pg-core';

/**
 * Properties Table
 *
 * Unified table for all user properties (homes, storage units, offices, etc.)
 * Replaces the separate homes and storageUnits tables in the old schema.
 *
 * PRD Requirement: Property → Location → Container → Item hierarchy
 */
export const properties = pgTable('properties', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),

  // Basic info
  name: varchar('name', { length: 255 }).notNull(),
  type: varchar('type', { length: 50 }).notNull(), // 'home', 'storage_unit', 'office'
  address: text('address'),
  notes: text('notes'),

  // Storage cost tracking (Phase 3)
  monthlyCost: numeric('monthly_cost', { precision: 10, scale: 2 }),
  costStartDate: date('cost_start_date'),

  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Property type enum for type safety
 */
export const PropertyType = {
  HOME: 'home',
  STORAGE_UNIT: 'storage_unit',
  OFFICE: 'office',
  OTHER: 'other',
} as const;

export type PropertyType = (typeof PropertyType)[keyof typeof PropertyType];

/**
 * TypeScript type inferred from Drizzle schema
 */
export type Property = typeof properties.$inferSelect;
export type NewProperty = typeof properties.$inferInsert;
