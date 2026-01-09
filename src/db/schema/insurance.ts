import {
  pgTable,
  uuid,
  text,
  numeric,
  timestamp,
  varchar,
  date,
  boolean,
} from 'drizzle-orm/pg-core';
import { items } from './items';
import { relations } from 'drizzle-orm';

/**
 * Insurance Policies Table
 *
 * Tracks user's insurance policies for documentation purposes.
 *
 * PRD Requirement: FR-4.3 Insurance Documentation Workflow
 */
export const insurancePolicies = pgTable('insurance_policies', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),

  // Policy information
  name: varchar('name', { length: 255 }).notNull(),
  provider: varchar('provider', { length: 255 }),
  policyNumber: varchar('policy_number', { length: 100 }),

  // Coverage details
  coverageAmount: numeric('coverage_amount', { precision: 12, scale: 2 }),
  deductible: numeric('deductible', { precision: 10, scale: 2 }),
  premiumMonthly: numeric('premium_monthly', { precision: 10, scale: 2 }),

  // Policy dates
  startDate: date('start_date'),
  renewalDate: date('renewal_date'),

  // Additional info
  notes: text('notes'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Item Insurance Table (Join Table)
 *
 * Links items to insurance policies for coverage tracking.
 */
export const itemInsurance = pgTable('item_insurance', {
  id: uuid('id').defaultRandom().primaryKey(),
  itemId: uuid('item_id')
    .notNull()
    .references(() => items.id, { onDelete: 'cascade' }),
  policyId: uuid('policy_id')
    .notNull()
    .references(() => insurancePolicies.id, { onDelete: 'cascade' }),

  // Coverage details for this specific item
  coveredValue: numeric('covered_value', { precision: 10, scale: 2 }),
  riderRequired: boolean('rider_required').default(false),
  notes: text('notes'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/**
 * Insurance policy relations
 */
export const insurancePoliciesRelations = relations(insurancePolicies, ({ many }) => ({
  itemInsurance: many(itemInsurance),
}));

export const itemInsuranceRelations = relations(itemInsurance, ({ one }) => ({
  item: one(items, {
    fields: [itemInsurance.itemId],
    references: [items.id],
  }),
  policy: one(insurancePolicies, {
    fields: [itemInsurance.policyId],
    references: [insurancePolicies.id],
  }),
}));

export type InsurancePolicy = typeof insurancePolicies.$inferSelect;
export type NewInsurancePolicy = typeof insurancePolicies.$inferInsert;
export type ItemInsurance = typeof itemInsurance.$inferSelect;
export type NewItemInsurance = typeof itemInsurance.$inferInsert;
