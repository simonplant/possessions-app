import {
  pgTable,
  uuid,
  text,
  varchar,
  jsonb,
  timestamp,
  boolean,
  integer,
  numeric,
  index,
} from 'drizzle-orm/pg-core';

/**
 * TMPL-001: Inventory Template System
 * Curated item lists for life stage cohorts to help users get started
 *
 * Cohorts:
 * - collegeStudent: Dorm room essentials
 * - firstApartment: First apartment basics
 * - movingInTogether: Combining households
 * - familyHome: Family with children
 * - downsizing: Retirement/downsizing
 */

// Cohort types
export const InventoryCohort = {
  COLLEGE_STUDENT: 'collegeStudent',
  FIRST_APARTMENT: 'firstApartment',
  MOVING_IN_TOGETHER: 'movingInTogether',
  FAMILY_HOME: 'familyHome',
  DOWNSIZING: 'downsizing',
} as const;

export type InventoryCohort = (typeof InventoryCohort)[keyof typeof InventoryCohort];

// Human-readable cohort names
export const COHORT_DISPLAY_NAMES: Record<InventoryCohort, string> = {
  collegeStudent: 'College Student',
  firstApartment: 'First Apartment',
  movingInTogether: 'Moving In Together',
  familyHome: 'Family Home',
  downsizing: 'Downsizing',
};

// Cohort descriptions
export const COHORT_DESCRIPTIONS: Record<InventoryCohort, string> = {
  collegeStudent: 'Essential items for dorm rooms and student living',
  firstApartment: 'Everything you need for your first place',
  movingInTogether: 'Combining two households into one',
  familyHome: 'Complete home inventory for families with children',
  downsizing: 'Focus on valuables and essentials when simplifying',
};

/**
 * Template item - a suggested item within a cohort template
 */
export interface TemplateItem {
  name: string;
  category: string;
  suggestedValueLow: number;
  suggestedValueHigh: number;
  description?: string;
  priority?: 'essential' | 'recommended' | 'optional';
}

/**
 * Inventory templates table
 * Stores curated templates for different life stage cohorts
 */
export const inventoryTemplates = pgTable(
  'inventory_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    // Template identification
    name: varchar('name', { length: 255 }).notNull(),
    cohort: varchar('cohort', { length: 50 }).$type<InventoryCohort>().notNull(),
    description: text('description'),

    // Template content
    items: jsonb('items').$type<TemplateItem[]>().notNull().default([]),
    categories: jsonb('categories').$type<string[]>().notNull().default([]),

    // Metadata
    itemCount: integer('item_count').notNull().default(0),
    totalValueLow: numeric('total_value_low', { precision: 10, scale: 2 }),
    totalValueHigh: numeric('total_value_high', { precision: 10, scale: 2 }),

    // Display order and visibility
    displayOrder: integer('display_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    isFeatured: boolean('is_featured').notNull().default(false),

    // Analytics
    usageCount: integer('usage_count').notNull().default(0),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    cohortIdx: index('inventory_templates_cohort_idx').on(table.cohort),
    activeIdx: index('inventory_templates_active_idx').on(table.isActive),
    featuredIdx: index('inventory_templates_featured_idx').on(table.isFeatured),
    displayOrderIdx: index('inventory_templates_display_order_idx').on(table.displayOrder),
  })
);

export type InventoryTemplate = typeof inventoryTemplates.$inferSelect;
export type NewInventoryTemplate = typeof inventoryTemplates.$inferInsert;
