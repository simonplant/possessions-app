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
import { users } from './users';

/**
 * Home Insurance Quotes Schema
 * INS-INT-001: Home insurance quotes - Use inventory for coverage
 *
 * Stores home insurance quotes generated from user inventory.
 * Supports affiliate deep linking for policy purchase.
 */

// Home insurance provider enum
export const homeInsuranceProviderEnum = pgEnum('home_insurance_provider', [
  'lemonade',
  'statefarm',
  'progressive',
  'allstate',
]);

// Coverage type enum
export const homeInsuranceCoverageTypeEnum = pgEnum('home_insurance_coverage_type', [
  'renters',
  'homeowners',
  'condo',
]);

// Coverage level enum
export const homeInsuranceCoverageLevelEnum = pgEnum('home_insurance_coverage_level', [
  'basic',
  'standard',
  'premium',
]);

/**
 * Home Insurance Quotes Table
 * Stores fetched quotes from home insurance providers
 */
export const homeInsuranceQuotes = pgTable('home_insurance_quotes', {
  id: uuid('id').defaultRandom().primaryKey(),

  // Link to user
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),

  // Provider info
  provider: homeInsuranceProviderEnum('provider').notNull(),
  providerQuoteId: text('provider_quote_id'), // External reference ID from provider

  // Coverage type and level
  coverageType: homeInsuranceCoverageTypeEnum('coverage_type').notNull(),
  coverageLevel: homeInsuranceCoverageLevelEnum('coverage_level').notNull(),
  coverageName: text('coverage_name').notNull(),
  coverageDescription: text('coverage_description'),

  // Coverage amounts
  personalPropertyCoverage: numeric('personal_property_coverage', { precision: 12, scale: 2 }).notNull(),
  liabilityCoverage: numeric('liability_coverage', { precision: 12, scale: 2 }),
  deductible: numeric('deductible', { precision: 10, scale: 2 }),

  // Pricing
  premiumMonthly: numeric('premium_monthly', { precision: 10, scale: 2 }).notNull(),
  premiumAnnual: numeric('premium_annual', { precision: 10, scale: 2 }).notNull(),
  currency: text('currency').default('USD').notNull(),

  // Inventory summary at quote time
  itemCount: integer('item_count'),
  highValueItemCount: integer('high_value_item_count'), // Items over threshold needing riders
  totalInventoryValue: numeric('total_inventory_value', { precision: 12, scale: 2 }),
  coverageSummary: jsonb('coverage_summary').$type<{
    totalValue: number;
    categoryBreakdown: Array<{
      category: string;
      count: number;
      totalValue: number;
    }>;
    highValueItems: Array<{
      id: string;
      name: string;
      value: number;
      category?: string;
      requiresRider: boolean;
    }>;
    locationBreakdown: Array<{
      locationId: string;
      locationName: string;
      itemCount: number;
      totalValue: number;
    }>;
  }>(),

  // Coverage details
  includedCoverages: jsonb('included_coverages').$type<string[]>(), // e.g., ['theft', 'fire', 'water damage']
  excludedPerils: jsonb('excluded_perils').$type<string[]>(), // e.g., ['flood', 'earthquake']
  ridersAvailable: jsonb('riders_available').$type<Array<{
    name: string;
    description: string;
    additionalPremium: number;
  }>>(),

  // High-value item handling
  scheduledItemsLimit: numeric('scheduled_items_limit', { precision: 10, scale: 2 }), // Per-item limit without rider
  requiresAppraisal: boolean('requires_appraisal').default(false).notNull(),

  // Provider ratings
  providerRating: numeric('provider_rating', { precision: 2, scale: 1 }), // e.g., 4.5
  providerReviewCount: integer('provider_review_count'),

  // Location info (snapshot at quote time)
  zipCode: text('zip_code'),
  state: text('state'),
  propertyType: text('property_type'), // 'apartment', 'house', 'condo'

  // Availability
  isAvailable: boolean('is_available').default(true).notNull(),
  availabilityMessage: text('availability_message'),

  // Affiliate deep link for purchase
  purchaseUrl: text('purchase_url'),
  affiliateParams: jsonb('affiliate_params').$type<Record<string, string>>(),

  // Documentation
  policyDetailsUrl: text('policy_details_url'),
  claimProcessUrl: text('claim_process_url'),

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
export type HomeInsuranceQuote = typeof homeInsuranceQuotes.$inferSelect;
export type NewHomeInsuranceQuote = typeof homeInsuranceQuotes.$inferInsert;
export type HomeInsuranceProvider = 'lemonade' | 'statefarm' | 'progressive' | 'allstate';
export type HomeInsuranceCoverageType = 'renters' | 'homeowners' | 'condo';
export type HomeInsuranceCoverageLevel = 'basic' | 'standard' | 'premium';

/**
 * Coverage level descriptions
 */
export const HOME_INSURANCE_COVERAGE_LEVELS: Record<
  HomeInsuranceCoverageLevel,
  {
    name: string;
    description: string;
    typicalCoverages: string[];
    typicalDeductible: number;
    rateMultiplier: number;
  }
> = {
  basic: {
    name: 'Basic Coverage',
    description: 'Essential protection for personal property',
    typicalCoverages: ['Fire', 'Theft', 'Vandalism', 'Smoke damage'],
    typicalDeductible: 1000,
    rateMultiplier: 1.0,
  },
  standard: {
    name: 'Standard Coverage',
    description: 'Comprehensive protection for most households',
    typicalCoverages: [
      'Fire',
      'Theft',
      'Vandalism',
      'Smoke damage',
      'Water damage',
      'Wind/Hail',
      'Liability',
    ],
    typicalDeductible: 500,
    rateMultiplier: 1.4,
  },
  premium: {
    name: 'Premium Coverage',
    description: 'Maximum protection with replacement cost coverage',
    typicalCoverages: [
      'All standard perils',
      'Replacement cost (no depreciation)',
      'Identity theft',
      'Equipment breakdown',
      'Extended liability',
      'Loss of use',
    ],
    typicalDeductible: 250,
    rateMultiplier: 2.0,
  },
};

/**
 * Provider information for display
 */
export const HOME_INSURANCE_PROVIDER_INFO: Record<
  HomeInsuranceProvider,
  {
    name: string;
    description: string;
    features: string[];
    websiteUrl: string;
    minCoverage: number;
    maxCoverage: number;
    supportedTypes: HomeInsuranceCoverageType[];
  }
> = {
  lemonade: {
    name: 'Lemonade',
    description: 'AI-powered instant insurance with fast claims',
    features: [
      'Instant quotes',
      'AI-powered claims',
      'Charitable giveback',
      'Mobile-first experience',
    ],
    websiteUrl: 'https://www.lemonade.com',
    minCoverage: 10000,
    maxCoverage: 300000,
    supportedTypes: ['renters', 'homeowners', 'condo'],
  },
  statefarm: {
    name: 'State Farm',
    description: 'Trusted nationwide insurance with local agents',
    features: [
      'Local agent support',
      'Bundle discounts',
      'Drive Safe & Save',
      'Good Neighbor guarantee',
    ],
    websiteUrl: 'https://www.statefarm.com',
    minCoverage: 15000,
    maxCoverage: 500000,
    supportedTypes: ['renters', 'homeowners', 'condo'],
  },
  progressive: {
    name: 'Progressive',
    description: 'Name Your Price coverage options',
    features: [
      'Name Your Price tool',
      'Multi-policy discounts',
      '24/7 claims service',
      'Online policy management',
    ],
    websiteUrl: 'https://www.progressive.com',
    minCoverage: 10000,
    maxCoverage: 400000,
    supportedTypes: ['renters', 'homeowners'],
  },
  allstate: {
    name: 'Allstate',
    description: "You're in good hands coverage",
    features: [
      'Claim RateGuard',
      'New Home Discount',
      'Easy Pay Plan',
      'Milewise program',
    ],
    websiteUrl: 'https://www.allstate.com',
    minCoverage: 15000,
    maxCoverage: 600000,
    supportedTypes: ['renters', 'homeowners', 'condo'],
  },
};

/**
 * High-value item threshold for scheduled coverage (home insurance)
 * Named differently to avoid conflict with moving-insurance-quotes threshold
 */
export const HOME_HIGH_VALUE_ITEM_THRESHOLD = 2500; // Items worth $2,500+ typically need scheduling

/**
 * Base monthly premium rates by coverage level (as percentage of coverage)
 */
export const BASE_MONTHLY_RATES: Record<HomeInsuranceCoverageLevel, number> = {
  basic: 0.001, // 0.1% of coverage per month (~1.2% annually)
  standard: 0.0014, // 0.14% per month (~1.7% annually)
  premium: 0.002, // 0.2% per month (~2.4% annually)
};
