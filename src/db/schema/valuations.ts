import { pgTable, uuid, text, numeric, timestamp, varchar } from 'drizzle-orm/pg-core';
import { items } from './items';
import { relations } from 'drizzle-orm';

/**
 * Valuations Table
 *
 * Tracks point-in-time value estimates for items.
 * Enables value history tracking and trend analysis.
 *
 * PRD Requirement: "Compound Value Over Time" - track value changes
 */
export const valuations = pgTable('valuations', {
  id: uuid('id').defaultRandom().primaryKey(),
  itemId: uuid('item_id')
    .notNull()
    .references(() => items.id, { onDelete: 'cascade' }),

  // Value information
  value: numeric('value', { precision: 10, scale: 2 }).notNull(),
  valuationType: varchar('valuation_type', { length: 50 }).notNull(), // 'purchase', 'estimated', 'appraised', 'insured', 'market'
  source: varchar('source', { length: 100 }), // 'user', 'ai_estimate', 'ebay', 'appraiser_name'
  confidence: numeric('confidence', { precision: 3, scale: 2 }), // 0.00-1.00

  // Supporting documentation
  notes: text('notes'),
  evidenceUrl: text('evidence_url'), // Receipt photo, appraisal document

  // When the valuation was made
  valuedAt: timestamp('valued_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/**
 * Valuation type enum for type safety
 */
export const ValuationType = {
  PURCHASE: 'purchase', // Original purchase price
  ESTIMATED: 'estimated', // AI or user estimate
  APPRAISED: 'appraised', // Professional appraisal
  INSURED: 'insured', // Insurance value
  MARKET: 'market', // Current market value
  REPLACEMENT: 'replacement', // Cost to replace
} as const;

export type ValuationType = (typeof ValuationType)[keyof typeof ValuationType];

/**
 * Valuation relations
 */
export const valuationsRelations = relations(valuations, ({ one }) => ({
  item: one(items, {
    fields: [valuations.itemId],
    references: [items.id],
  }),
}));

export type Valuation = typeof valuations.$inferSelect;
export type NewValuation = typeof valuations.$inferInsert;
