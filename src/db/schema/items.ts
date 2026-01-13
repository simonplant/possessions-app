import {
  pgTable,
  uuid,
  text as pgText,
  varchar,
  text,
  numeric,
  jsonb,
  timestamp,
  date,
  integer,
  boolean,
  index,
} from 'drizzle-orm/pg-core';
import { users } from './users';
import { buildings } from './buildings';
import { locations } from './locations';
import { containers } from './containers';

// Item state enum
export const ItemState = {
  // Draft state (incomplete items)
  DRAFT: 'DRAFT', // Item saved with minimal data, needs completion
  // Active states
  ACTIVE: 'ACTIVE', // Item is accessible in known location
  PACKED: 'PACKED', // Item is inside a closed container
  IN_TRANSIT: 'IN_TRANSIT', // Item is moving between buildings
  STORED: 'STORED', // Item is in long-term storage
  LOANED: 'LOANED', // Item is temporarily assigned to a person
  LISTED: 'LISTED', // Item is listed for sale
  UNKNOWN: 'UNKNOWN', // User flagged "I can't find this"
  // Terminal states (item no longer owned)
  SOLD: 'SOLD', // Item was sold
  DONATED: 'DONATED', // Item was donated
  DISPOSED: 'DISPOSED', // Item was discarded/thrown away
} as const;

export type ItemState = (typeof ItemState)[keyof typeof ItemState];

// Item condition enum (C4-001)
export const ItemCondition = {
  NEW: 'new',
  EXCELLENT: 'excellent',
  GOOD: 'good',
  FAIR: 'fair',
  POOR: 'poor',
} as const;

export type ItemCondition = (typeof ItemCondition)[keyof typeof ItemCondition];

// Condition photo with timestamp (C4-001)
export interface ConditionPhoto {
  url: string;
  takenAt: string; // ISO timestamp
  condition: ItemCondition;
  notes?: string;
}

export const items = pgTable(
  'items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: pgText('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // Basic info
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    category: varchar('category', { length: 100 }),
    subCategory: varchar('sub_category', { length: 100 }),

    // Current location tracking (Building → Location → Container hierarchy)
    currentBuildingId: uuid('current_building_id').references(() => buildings.id, {
      onDelete: 'set null',
    }),
    currentLocationId: uuid('current_location_id').references(() => locations.id, {
      onDelete: 'set null',
    }),
    currentContainerId: uuid('current_container_id').references(() => containers.id, {
      onDelete: 'set null',
    }),

    // Item state
    state: varchar('state', { length: 50 }).$type<ItemState>().notNull().default('ACTIVE'),

    // Item details
    quantity: numeric('quantity').default('1'),
    value: numeric('value', { precision: 10, scale: 2 }),

    // Condition tracking (C4-001)
    condition: varchar('condition', { length: 20 }).$type<ItemCondition>(),
    conditionPhotos: jsonb('condition_photos').$type<ConditionPhoto[]>().default([]),

    // Physical attributes
    dimensions: jsonb('dimensions').$type<{
      length?: number;
      width?: number;
      height?: number;
      unit?: string;
    }>(),
    weight: jsonb('weight').$type<{ value?: number; unit?: string }>(),

    // Media and AI data
    images: jsonb('images').$type<string[]>().default([]),
    aiExtractedData: jsonb('ai_extracted_data').$type<Record<string, unknown>>(),

    // Insurance and financial tracking (Phase 3)
    purchaseDate: date('purchase_date'),
    purchasePrice: numeric('purchase_price', { precision: 10, scale: 2 }),
    currentValue: numeric('current_value', { precision: 10, scale: 2 }),

    // Loaning tracking
    loanedTo: text('loaned_to'), // Person or entity name
    loanedDate: date('loaned_date'),
    expectedReturnDate: date('expected_return_date'),

    // Selling/listing tracking
    listingPlatform: varchar('listing_platform', { length: 100 }), // eBay, FB Marketplace, Craigslist, etc.
    listingPrice: numeric('listing_price', { precision: 10, scale: 2 }),
    listingUrl: text('listing_url'),
    listedAt: timestamp('listed_at'),
    soldPrice: numeric('sold_price', { precision: 10, scale: 2 }),
    soldAt: timestamp('sold_at'),

    // Disposal tracking
    disposedAt: timestamp('disposed_at'),
    disposalMethod: varchar('disposal_method', { length: 50 }), // donated, disposed, sold
    disposalNotes: text('disposal_notes'),

    // Moving and destination
    destination: text('destination'),
    notes: text('notes'),

    // Data currency / verification tracking (Phase 1)
    lastVerifiedAt: timestamp('last_verified_at'),
    verificationDueAt: timestamp('verification_due_at'),
    stalenessScore: integer('staleness_score').default(0), // 0-100, higher = more stale
    needsReview: boolean('needs_review').default(false),

    // Recent access tracking (DATA-009)
    lastAccessedAt: timestamp('last_accessed_at'),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    // Performance indexes for common queries
    userIdIdx: index('items_user_id_idx').on(table.userId),
    stateIdx: index('items_state_idx').on(table.state),
    buildingIdx: index('items_building_id_idx').on(table.currentBuildingId),
    locationIdx: index('items_location_id_idx').on(table.currentLocationId),
    containerIdx: index('items_container_id_idx').on(table.currentContainerId),
    createdAtIdx: index('items_created_at_idx').on(table.createdAt),
    verifiedAtIdx: index('items_verified_at_idx').on(table.lastVerifiedAt),
    lastAccessedAtIdx: index('items_last_accessed_at_idx').on(table.lastAccessedAt),
    // Composite index for user + state queries
    userStateIdx: index('items_user_state_idx').on(table.userId, table.state),
  })
);

/**
 * TypeScript types inferred from Drizzle schema
 */
export type Item = typeof items.$inferSelect;
export type NewItem = typeof items.$inferInsert;
