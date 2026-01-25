import {
  pgTable,
  text,
  timestamp,
  uuid,
  numeric,
  integer,
  boolean,
  pgEnum,
  jsonb,
} from 'drizzle-orm/pg-core';
import { movingProjects } from './moving-projects';

/**
 * Full-Service Mover Quotes Schema
 * MOV-INT-003: Full-service mover integration - MovingHelper, Unpakt
 *
 * Stores quotes from professional moving companies for moving projects.
 * Supports affiliate deep linking for booking conversions.
 */

// Move type enum for local vs long-distance
export const moveTypeEnum = pgEnum('move_type', ['local', 'long_distance', 'interstate']);

// Full-service mover provider enum
export const moverProviderEnum = pgEnum('mover_provider', [
  'movinghelper',
  'unpakt',
  'movingapt',
]);

/**
 * Full-Service Mover Quotes Table
 * Stores fetched quotes from professional moving companies
 */
export const fullserviceMoverQuotes = pgTable('fullservice_mover_quotes', {
  id: uuid('id').defaultRandom().primaryKey(),

  // Link to moving project
  projectId: uuid('project_id')
    .notNull()
    .references(() => movingProjects.id, { onDelete: 'cascade' }),

  // Provider info
  provider: moverProviderEnum('provider').notNull(),
  providerQuoteId: text('provider_quote_id'), // External reference ID from provider

  // Company details (the actual moving company, not the aggregator)
  companyName: text('company_name').notNull(),
  companyId: text('company_id'), // ID within the provider's system
  companyRating: numeric('company_rating', { precision: 2, scale: 1 }), // e.g., 4.8
  companyReviewCount: integer('company_review_count'),
  companyLicenseNumber: text('company_license_number'), // DOT/MC number
  companyYearsInBusiness: integer('company_years_in_business'),
  companyLogoUrl: text('company_logo_url'),

  // Move type classification
  moveType: moveTypeEnum('move_type').notNull(),
  distanceMiles: integer('distance_miles'),

  // Inventory manifest - captured at quote time
  itemCount: integer('item_count'),
  containerCount: integer('container_count'),
  estimatedWeight: numeric('estimated_weight', { precision: 10, scale: 2 }), // lbs
  estimatedCubicFeet: numeric('estimated_cubic_feet', { precision: 10, scale: 2 }),
  manifestSnapshot: jsonb('manifest_snapshot').$type<{
    items: Array<{ name: string; category?: string; weight?: number }>;
    containers: Array<{ name: string; size?: string }>;
    generatedAt: string;
  }>(),

  // Service details
  serviceLevel: text('service_level'), // 'basic', 'standard', 'premium', 'white_glove'
  serviceDescription: text('service_description'),
  includedServices: jsonb('included_services').$type<string[]>(), // e.g., ['packing', 'unpacking', 'furniture assembly']
  additionalServices: jsonb('additional_services').$type<
    Array<{ name: string; price: number; included: boolean }>
  >(),

  // Pricing
  estimatedPrice: numeric('estimated_price', { precision: 10, scale: 2 }).notNull(),
  priceRangeLow: numeric('price_range_low', { precision: 10, scale: 2 }),
  priceRangeHigh: numeric('price_range_high', { precision: 10, scale: 2 }),
  bindingEstimate: boolean('binding_estimate').default(false).notNull(), // true = price won't change
  depositRequired: numeric('deposit_required', { precision: 10, scale: 2 }),
  depositPercent: integer('deposit_percent'),
  currency: text('currency').default('USD').notNull(),

  // Location info
  fromZipCode: text('from_zip_code'),
  fromAddress: text('from_address'),
  toZipCode: text('to_zip_code'),
  toAddress: text('to_address'),

  // Scheduling
  moveDate: timestamp('move_date', { mode: 'date' }),
  estimatedDuration: text('estimated_duration'), // e.g., "4-6 hours"
  availableSlots: jsonb('available_slots').$type<
    Array<{ date: string; timeSlot: string; available: boolean }>
  >(),

  // Insurance & liability
  liabilityCoverage: text('liability_coverage'), // e.g., '$0.60 per pound per article'
  fullValueProtection: numeric('full_value_protection', { precision: 10, scale: 2 }), // Optional FVP cost
  insuranceIncluded: boolean('insurance_included').default(false).notNull(),

  // Availability
  isAvailable: boolean('is_available').default(true).notNull(),
  availabilityMessage: text('availability_message'),

  // Affiliate deep link for booking
  bookingUrl: text('booking_url'),
  affiliateParams: jsonb('affiliate_params').$type<Record<string, string>>(),

  // Quote validity
  quotedAt: timestamp('quoted_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at'),

  // Tracking - quote to booking funnel
  isSelected: boolean('is_selected').default(false).notNull(), // User selected this quote
  clickedAt: timestamp('clicked_at'), // When user clicked booking link
  bookedAt: timestamp('booked_at'), // When booking was confirmed (conversion)
  followUpRequestedAt: timestamp('follow_up_requested_at'), // When user requested follow-up
  followUpCompletedAt: timestamp('follow_up_completed_at'), // When mover followed up

  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Type exports
 */
export type FullserviceMoverQuote = typeof fullserviceMoverQuotes.$inferSelect;
export type NewFullserviceMoverQuote = typeof fullserviceMoverQuotes.$inferInsert;
export type MoverProvider = 'movinghelper' | 'unpakt' | 'movingapt';
export type MoveType = 'local' | 'long_distance' | 'interstate';

/**
 * Service level descriptions
 */
export const SERVICE_LEVELS: Record<
  string,
  { name: string; description: string; typicalServices: string[] }
> = {
  basic: {
    name: 'Basic Move',
    description: 'Loading and unloading only - you pack, they move',
    typicalServices: ['Loading', 'Unloading', 'Basic furniture disassembly/assembly'],
  },
  standard: {
    name: 'Standard Move',
    description: 'Full moving service with basic packing',
    typicalServices: ['Loading', 'Unloading', 'Furniture disassembly/assembly', 'Basic packing'],
  },
  premium: {
    name: 'Premium Move',
    description: 'Full-service move with complete packing and unpacking',
    typicalServices: [
      'Loading',
      'Unloading',
      'Furniture disassembly/assembly',
      'Full packing',
      'Unpacking',
      'Debris removal',
    ],
  },
  white_glove: {
    name: 'White Glove Move',
    description: 'Luxury full-service move with specialty handling',
    typicalServices: [
      'Loading',
      'Unloading',
      'Furniture disassembly/assembly',
      'Full packing',
      'Unpacking',
      'Debris removal',
      'Specialty item handling',
      'Antique/artwork protection',
      'Storage coordination',
    ],
  },
};

/**
 * Provider information for display
 */
export const MOVER_PROVIDER_INFO: Record<
  MoverProvider,
  {
    name: string;
    description: string;
    features: string[];
    websiteUrl: string;
    supportsLocalMoves: boolean;
    supportsLongDistanceMoves: boolean;
  }
> = {
  movinghelper: {
    name: 'Moving.com Helper',
    description: 'Compare quotes from licensed, vetted moving companies',
    features: [
      'Multiple company quotes',
      'Verified reviews',
      'DOT-licensed movers',
      'Price match guarantee',
    ],
    websiteUrl: 'https://www.moving.com/moving-companies',
    supportsLocalMoves: true,
    supportsLongDistanceMoves: true,
  },
  unpakt: {
    name: 'Unpakt',
    description: 'Instant online quotes with transparent pricing',
    features: [
      'Instant booking',
      'Guaranteed prices',
      'No hidden fees',
      'Real-time tracking',
    ],
    websiteUrl: 'https://www.unpakt.com',
    supportsLocalMoves: true,
    supportsLongDistanceMoves: true,
  },
  movingapt: {
    name: 'Moving APT',
    description: 'Apartment moving specialists with flat-rate pricing',
    features: [
      'Flat-rate pricing',
      'Apartment specialists',
      'Last-minute availability',
      'Binding estimates',
    ],
    websiteUrl: 'https://www.movingapt.com',
    supportsLocalMoves: true,
    supportsLongDistanceMoves: true,
  },
};

/**
 * Move type distance thresholds
 */
export const MOVE_TYPE_THRESHOLDS = {
  LOCAL_MAX_MILES: 50, // Up to 50 miles is local
  LONG_DISTANCE_MIN_MILES: 100, // 100+ miles is long distance
  INTERSTATE_KEYWORD: 'interstate', // State boundary crossing
};

/**
 * Weight estimation constants for manifest generation
 */
export const WEIGHT_ESTIMATION = {
  DEFAULT_LBS_PER_ITEM: 10,
  DEFAULT_LBS_PER_CONTAINER: 30,
  CUBIC_FEET_PER_LB: 0.15, // Rough estimate
  LBS_PER_CUBIC_FOOT: 7, // Average density
};
