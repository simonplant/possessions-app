import {
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
  numeric,
  integer,
  boolean,
  pgEnum,
  jsonb,
  real,
} from 'drizzle-orm/pg-core';
import { users } from './users';

/**
 * Storage Finder Quotes Schema
 * STOR-INT-001: Self-storage finder - Find and reserve units
 *
 * Stores quotes from storage providers (SpareFoot, Public Storage, etc.)
 * Supports unit size recommendations based on container count.
 * Tracks deep links for reservation conversions.
 */

// Storage unit size enum based on common self-storage sizes
export const storageUnitSizeEnum = pgEnum('storage_unit_size', [
  '5x5', // 25 sq ft - closet, small items
  '5x10', // 50 sq ft - walk-in closet, studio contents
  '5x15', // 75 sq ft - large closet
  '10x10', // 100 sq ft - 1BR apartment, small office
  '10x15', // 150 sq ft - 2BR apartment
  '10x20', // 200 sq ft - 2-3BR home
  '10x25', // 250 sq ft - 3BR home
  '10x30', // 300 sq ft - 3-4BR home, large items
]);

// Storage provider enum
export const storageProviderEnum = pgEnum('storage_provider', [
  'sparefoot',
  'public_storage',
  'extra_space',
  'cubesmart',
  'life_storage',
  'other',
]);

// Storage unit features
export interface StorageUnitFeatures {
  climateControl?: boolean;
  driveUpAccess?: boolean;
  firstFloor?: boolean;
  elevator?: boolean;
  security24hr?: boolean;
  indoorAccess?: boolean;
  outdoorAccess?: boolean;
  alarmSystem?: boolean;
  videoSurveillance?: boolean;
  onSiteManager?: boolean;
  fenced?: boolean;
  lighting?: boolean;
}

/**
 * Storage Finder Quotes Table
 * Stores fetched quotes from storage providers
 */
export const storageFinderQuotes = pgTable('storage_finder_quotes', {
  id: uuid('id').defaultRandom().primaryKey(),

  // User context
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),

  // Provider info
  provider: storageProviderEnum('provider').notNull(),
  providerFacilityId: text('provider_facility_id'), // External facility ID from provider
  providerQuoteId: text('provider_quote_id'), // External quote ID if applicable

  // Facility details
  facilityName: text('facility_name').notNull(),
  facilityAddress: text('facility_address'),
  facilityCity: text('facility_city'),
  facilityState: varchar('facility_state', { length: 2 }),
  facilityZipCode: varchar('facility_zip_code', { length: 10 }),
  facilityPhone: varchar('facility_phone', { length: 20 }),
  facilityRating: real('facility_rating'), // 0-5 star rating
  facilityReviewCount: integer('facility_review_count'),
  distanceMiles: real('distance_miles'), // Distance from user's search location

  // Unit details
  unitSize: storageUnitSizeEnum('unit_size').notNull(),
  unitSquareFeet: integer('unit_square_feet'),
  unitDescription: text('unit_description'), // e.g., "10x10 Climate-Controlled"
  unitFloor: integer('unit_floor'), // Floor number if applicable

  // Features
  features: jsonb('features').$type<StorageUnitFeatures>(),

  // Pricing
  monthlyPrice: numeric('monthly_price', { precision: 10, scale: 2 }).notNull(),
  firstMonthPrice: numeric('first_month_price', { precision: 10, scale: 2 }), // Promotional price
  adminFee: numeric('admin_fee', { precision: 10, scale: 2 }),
  securityDeposit: numeric('security_deposit', { precision: 10, scale: 2 }),
  moveInCost: numeric('move_in_cost', { precision: 10, scale: 2 }), // Total to move in
  currency: varchar('currency', { length: 3 }).default('USD').notNull(),

  // Promotions
  promotionText: text('promotion_text'), // e.g., "First month free!"
  promotionEndDate: timestamp('promotion_end_date', { mode: 'date' }),

  // Availability
  isAvailable: boolean('is_available').default(true).notNull(),
  availableDate: timestamp('available_date', { mode: 'date' }),
  availabilityMessage: text('availability_message'),

  // Recommendation context
  containerCount: integer('container_count'), // Number of containers this size fits
  recommendedReason: text('recommended_reason'), // Why this size was recommended

  // Deep link for reservation
  reservationUrl: text('reservation_url'),
  deepLinkId: text('deep_link_id'), // Reference to generated_deep_links table
  affiliateParams: jsonb('affiliate_params').$type<Record<string, string>>(),

  // Quote validity
  quotedAt: timestamp('quoted_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at'),

  // Search context
  searchZipCode: varchar('search_zip_code', { length: 10 }),
  searchRadius: integer('search_radius'), // miles

  // Tracking
  isSelected: boolean('is_selected').default(false).notNull(), // User selected this quote
  clickedAt: timestamp('clicked_at'), // When user clicked reservation link
  convertedAt: timestamp('converted_at'), // When reservation was completed

  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Type exports
 */
export type StorageFinderQuote = typeof storageFinderQuotes.$inferSelect;
export type NewStorageFinderQuote = typeof storageFinderQuotes.$inferInsert;
export type StorageUnitSize =
  | '5x5'
  | '5x10'
  | '5x15'
  | '10x10'
  | '10x15'
  | '10x20'
  | '10x25'
  | '10x30';
export type StorageProvider =
  | 'sparefoot'
  | 'public_storage'
  | 'extra_space'
  | 'cubesmart'
  | 'life_storage'
  | 'other';

/**
 * Storage unit size recommendations based on container count
 * Maps number of containers/boxes to recommended storage unit size
 */
export const STORAGE_SIZE_RECOMMENDATIONS: Record<
  StorageUnitSize,
  {
    minContainers: number;
    maxContainers: number;
    squareFeet: number;
    description: string;
    typicalUse: string;
  }
> = {
  '5x5': {
    minContainers: 0,
    maxContainers: 10,
    squareFeet: 25,
    description: 'Small Closet',
    typicalUse: 'Boxes, small furniture, seasonal items',
  },
  '5x10': {
    minContainers: 11,
    maxContainers: 25,
    squareFeet: 50,
    description: 'Walk-In Closet',
    typicalUse: 'Studio or small office contents',
  },
  '5x15': {
    minContainers: 26,
    maxContainers: 40,
    squareFeet: 75,
    description: 'Large Closet',
    typicalUse: 'Large closet or small room',
  },
  '10x10': {
    minContainers: 41,
    maxContainers: 70,
    squareFeet: 100,
    description: 'Half Garage',
    typicalUse: '1-bedroom apartment, small office',
  },
  '10x15': {
    minContainers: 71,
    maxContainers: 100,
    squareFeet: 150,
    description: 'Large Room',
    typicalUse: '2-bedroom apartment contents',
  },
  '10x20': {
    minContainers: 101,
    maxContainers: 140,
    squareFeet: 200,
    description: 'One-Car Garage',
    typicalUse: '2-3 bedroom home contents',
  },
  '10x25': {
    minContainers: 141,
    maxContainers: 180,
    squareFeet: 250,
    description: 'Large Garage',
    typicalUse: '3-bedroom home, large furniture',
  },
  '10x30': {
    minContainers: 181,
    maxContainers: 999,
    squareFeet: 300,
    description: 'Two-Car Garage',
    typicalUse: '3-4+ bedroom home, vehicles, boats',
  },
};
