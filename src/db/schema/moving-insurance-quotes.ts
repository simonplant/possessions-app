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
 * Moving Insurance Quotes Schema
 * MOV-INT-008: Moving insurance - Transit coverage for valuables
 *
 * Stores transit insurance quotes for moving projects.
 * Supports affiliate deep linking for policy purchase.
 */

// Transit insurance provider enum
export const transitInsuranceProviderEnum = pgEnum('transit_insurance_provider', [
  'movinginsurance',
  'reli',
  'aimco',
]);

// Coverage tier enum
export const coverageTierEnum = pgEnum('coverage_tier', [
  'basic',
  'standard',
  'comprehensive',
  'premium',
]);

/**
 * Moving Insurance Quotes Table
 * Stores fetched quotes from transit insurance providers
 */
export const movingInsuranceQuotes = pgTable('moving_insurance_quotes', {
  id: uuid('id').defaultRandom().primaryKey(),

  // Link to moving project
  projectId: uuid('project_id')
    .notNull()
    .references(() => movingProjects.id, { onDelete: 'cascade' }),

  // Provider info
  provider: transitInsuranceProviderEnum('provider').notNull(),
  providerQuoteId: text('provider_quote_id'), // External reference ID from provider

  // Coverage tier
  coverageTier: coverageTierEnum('coverage_tier').notNull(),
  coverageName: text('coverage_name').notNull(),
  coverageDescription: text('coverage_description'),

  // Coverage amounts
  totalCoverageAmount: numeric('total_coverage_amount', { precision: 12, scale: 2 }).notNull(),
  perItemLimit: numeric('per_item_limit', { precision: 10, scale: 2 }),
  deductible: numeric('deductible', { precision: 10, scale: 2 }),

  // Pricing
  premiumAmount: numeric('premium_amount', { precision: 10, scale: 2 }).notNull(),
  premiumRate: numeric('premium_rate', { precision: 6, scale: 4 }), // e.g., 0.0150 = 1.5%
  currency: text('currency').default('USD').notNull(),

  // Inventory summary
  itemCount: integer('item_count'),
  highValueItemCount: integer('high_value_item_count'), // Items over threshold
  totalInventoryValue: numeric('total_inventory_value', { precision: 12, scale: 2 }),
  insuredItemsSnapshot: jsonb('insured_items_snapshot').$type<
    Array<{
      id: string;
      name: string;
      value: number;
      category?: string;
      requiresRider: boolean;
    }>
  >(),

  // Coverage details
  includedPerils: jsonb('included_perils').$type<string[]>(), // e.g., ['theft', 'damage', 'loss']
  excludedPerils: jsonb('excluded_perils').$type<string[]>(), // e.g., ['acts of god', 'war']
  requiresItemization: boolean('requires_itemization').default(false).notNull(),
  maxClaimPeriod: integer('max_claim_period'), // Days after delivery to file claim

  // Provider ratings
  providerRating: numeric('provider_rating', { precision: 2, scale: 1 }), // e.g., 4.5
  providerReviewCount: integer('provider_review_count'),

  // Move details (snapshot at quote time)
  fromZipCode: text('from_zip_code'),
  toZipCode: text('to_zip_code'),
  moveDate: timestamp('move_date', { mode: 'date' }),
  estimatedTransitDays: integer('estimated_transit_days'),

  // Availability
  isAvailable: boolean('is_available').default(true).notNull(),
  availabilityMessage: text('availability_message'),

  // Affiliate deep link for purchase
  purchaseUrl: text('purchase_url'),
  affiliateParams: jsonb('affiliate_params').$type<Record<string, string>>(),

  // Certificate and documentation
  certificateTemplateUrl: text('certificate_template_url'),
  claimProcessUrl: text('claim_process_url'),
  policyDocumentUrl: text('policy_document_url'),

  // Quote validity
  quotedAt: timestamp('quoted_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at'),

  // Tracking - quote to purchase funnel
  isSelected: boolean('is_selected').default(false).notNull(),
  clickedAt: timestamp('clicked_at'),
  purchasedAt: timestamp('purchased_at'),
  policyNumber: text('policy_number'), // Set after purchase confirmation

  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Type exports
 */
export type MovingInsuranceQuote = typeof movingInsuranceQuotes.$inferSelect;
export type NewMovingInsuranceQuote = typeof movingInsuranceQuotes.$inferInsert;
export type TransitInsuranceProvider = 'movinginsurance' | 'reli' | 'aimco';
export type CoverageTier = 'basic' | 'standard' | 'comprehensive' | 'premium';

/**
 * Coverage tier descriptions
 */
export const COVERAGE_TIERS: Record<
  CoverageTier,
  {
    name: string;
    description: string;
    typicalPerils: string[];
    typicalDeductible: number;
    rateMultiplier: number;
  }
> = {
  basic: {
    name: 'Basic Coverage',
    description: 'Essential protection against major damage and total loss',
    typicalPerils: ['Total loss', 'Major damage', 'Theft'],
    typicalDeductible: 500,
    rateMultiplier: 1.0,
  },
  standard: {
    name: 'Standard Coverage',
    description: 'Balanced protection for most household moves',
    typicalPerils: ['Total loss', 'Damage', 'Theft', 'Water damage', 'Fire'],
    typicalDeductible: 250,
    rateMultiplier: 1.5,
  },
  comprehensive: {
    name: 'Comprehensive Coverage',
    description: 'Extended protection including accidental damage',
    typicalPerils: [
      'Total loss',
      'Damage',
      'Theft',
      'Water damage',
      'Fire',
      'Accidental breakage',
      'Mysterious disappearance',
    ],
    typicalDeductible: 100,
    rateMultiplier: 2.0,
  },
  premium: {
    name: 'Premium Coverage',
    description: 'Maximum protection with replacement value coverage',
    typicalPerils: [
      'All risk',
      'Replacement value',
      'Pairs and sets',
      'Mechanical/electrical breakdown',
    ],
    typicalDeductible: 0,
    rateMultiplier: 3.0,
  },
};

/**
 * Provider information for display
 */
export const TRANSIT_INSURANCE_PROVIDER_INFO: Record<
  TransitInsuranceProvider,
  {
    name: string;
    description: string;
    features: string[];
    websiteUrl: string;
    minCoverage: number;
    maxCoverage: number;
  }
> = {
  movinginsurance: {
    name: 'MovingInsurance.com',
    description: 'Specialized transit insurance for household moves',
    features: [
      'Instant coverage certificates',
      'No deductible options',
      'Full replacement value',
      '24/7 claims support',
    ],
    websiteUrl: 'https://www.movinginsurance.com',
    minCoverage: 5000,
    maxCoverage: 500000,
  },
  reli: {
    name: 'Reli Insurance',
    description: 'Modern, digital-first moving insurance',
    features: [
      'Instant quotes',
      'Mobile-friendly claims',
      'Photo documentation',
      'Fast claim payouts',
    ],
    websiteUrl: 'https://www.reli.com',
    minCoverage: 1000,
    maxCoverage: 250000,
  },
  aimco: {
    name: 'AIMCO Transit Insurance',
    description: 'Premium coverage for valuable collections and antiques',
    features: [
      'Specialty item coverage',
      'Antique appraisal support',
      'White glove claims handling',
      'Worldwide coverage',
    ],
    websiteUrl: 'https://www.aimco.com',
    minCoverage: 10000,
    maxCoverage: 2000000,
  },
};

/**
 * High-value item threshold for special handling
 */
export const HIGH_VALUE_ITEM_THRESHOLD = 5000; // Items worth $5,000+ need itemization

/**
 * Base premium rates by coverage tier (as percentage of coverage)
 */
export const BASE_PREMIUM_RATES: Record<CoverageTier, number> = {
  basic: 0.01, // 1% of coverage
  standard: 0.015, // 1.5% of coverage
  comprehensive: 0.02, // 2% of coverage
  premium: 0.03, // 3% of coverage
};
