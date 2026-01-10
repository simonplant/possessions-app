import {
  pgTable,
  text,
  timestamp,
  pgEnum,
  boolean,
  integer,
  jsonb,
  real,
} from 'drizzle-orm/pg-core';
import { users } from './users';

/**
 * Integration Framework Schema
 * INTEG-001: Integration framework - Base architecture for partner connections
 *
 * Provides:
 * - Partner configuration management
 * - Affiliate link tracking with attribution
 * - A/B testing framework for integration placements
 * - User integration preferences
 * - Analytics for integration usage
 */

// Partner type enum
export const partnerTypeEnum = pgEnum('partner_type', [
  'affiliate', // Revenue share from purchases
  'data_enrichment', // Product data providers
  'marketplace', // Buying/selling marketplaces
  'insurance', // Insurance partners
  'moving', // Moving service providers
  'storage', // Storage service providers
]);

// Partner status enum
export const partnerStatusEnum = pgEnum('partner_status', [
  'active',
  'inactive',
  'pending_approval',
  'suspended',
]);

// A/B test status enum
export const abTestStatusEnum = pgEnum('ab_test_status', [
  'draft',
  'running',
  'paused',
  'completed',
  'cancelled',
]);

// A/B test variant assignment
export const abVariantEnum = pgEnum('ab_variant', ['control', 'variant_a', 'variant_b']);

/**
 * Partners Table
 * Stores partner configurations with API credentials and settings
 */
export const partners = pgTable('partners', {
  id: text('id')
    .notNull()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  // Partner identity
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(), // e.g., "amazon", "ebay", "uhaul"
  description: text('description'),
  logoUrl: text('logo_url'),
  websiteUrl: text('website_url'),

  // Partner classification
  type: partnerTypeEnum('type').notNull(),
  status: partnerStatusEnum('status').notNull().default('pending_approval'),

  // API configuration (encrypted in production)
  // Note: API keys stored here should be encrypted at application level
  affiliateId: text('affiliate_id'), // Our affiliate ID with the partner
  apiKeyEncrypted: text('api_key_encrypted'), // Encrypted API key
  apiEndpoint: text('api_endpoint'), // Partner API endpoint

  // Rate limiting configuration
  rateLimitPerMinute: integer('rate_limit_per_minute').default(60),
  rateLimitPerHour: integer('rate_limit_per_hour').default(1000),

  // Revenue sharing
  revenueSharePercentage: real('revenue_share_percentage').default(0),

  // Feature flags for this partner
  features: jsonb('features').$type<{
    deepLinking?: boolean;
    priceComparison?: boolean;
    productLookup?: boolean;
    sellIntegration?: boolean;
  }>(),

  // Metadata
  metadata: jsonb('metadata').$type<Record<string, unknown>>(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * User Integration Preferences
 * Stores per-user settings for partner integrations
 */
export const userIntegrationPreferences = pgTable('user_integration_preferences', {
  id: text('id')
    .notNull()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),

  partnerId: text('partner_id')
    .notNull()
    .references(() => partners.id, { onDelete: 'cascade' }),

  // User preferences
  enabled: boolean('enabled').notNull().default(true),

  // User-specific settings
  settings: jsonb('settings').$type<Record<string, unknown>>(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Link Clicks Table
 * Tracks affiliate link clicks for attribution and analytics
 */
export const linkClicks = pgTable('link_clicks', {
  id: text('id')
    .notNull()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  // Attribution
  userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
  partnerId: text('partner_id')
    .notNull()
    .references(() => partners.id, { onDelete: 'cascade' }),

  // Click context
  sourceType: text('source_type').notNull(), // 'item_detail', 'search_result', 'recommendation'
  sourceId: text('source_id'), // Item ID, container ID, etc.
  placement: text('placement'), // UI placement identifier

  // Link details
  targetUrl: text('target_url').notNull(),
  affiliateParams: jsonb('affiliate_params').$type<Record<string, string>>(),

  // A/B test tracking
  abTestId: text('ab_test_id'),
  abVariant: abVariantEnum('ab_variant'),

  // Analytics
  deviceType: text('device_type'), // 'mobile', 'tablet', 'desktop'
  userAgent: text('user_agent'),
  ipCountry: text('ip_country'), // 2-letter country code

  // Conversion tracking
  conversionId: text('conversion_id'), // Set when conversion is reported
  conversionValue: real('conversion_value'),
  convertedAt: timestamp('converted_at', { mode: 'date' }),

  clickedAt: timestamp('clicked_at').defaultNow().notNull(),
});

/**
 * A/B Tests Table
 * Stores A/B test configurations for integration placements
 */
export const abTests = pgTable('ab_tests', {
  id: text('id')
    .notNull()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  // Test identity
  name: text('name').notNull(),
  description: text('description'),

  // Test configuration
  status: abTestStatusEnum('status').notNull().default('draft'),
  testType: text('test_type').notNull(), // 'placement', 'partner', 'cta_text'

  // Target configuration
  targetPartnerId: text('target_partner_id').references(() => partners.id, {
    onDelete: 'set null',
  }),
  targetPlacement: text('target_placement'), // UI placement to test

  // Variants configuration
  variants: jsonb('variants')
    .$type<{
      control: { enabled: boolean; config: Record<string, unknown> };
      variant_a?: { enabled: boolean; config: Record<string, unknown> };
      variant_b?: { enabled: boolean; config: Record<string, unknown> };
    }>()
    .notNull(),

  // Traffic allocation (percentages, should sum to 100)
  trafficAllocation: jsonb('traffic_allocation')
    .$type<{
      control: number;
      variant_a?: number;
      variant_b?: number;
    }>()
    .notNull(),

  // Success metrics
  primaryMetric: text('primary_metric').notNull(), // 'click_rate', 'conversion_rate', 'revenue'
  minimumSampleSize: integer('minimum_sample_size').default(1000),

  // Results
  results: jsonb('results').$type<{
    control?: { impressions: number; clicks: number; conversions: number; revenue: number };
    variant_a?: { impressions: number; clicks: number; conversions: number; revenue: number };
    variant_b?: { impressions: number; clicks: number; conversions: number; revenue: number };
  }>(),

  // Timing
  startedAt: timestamp('started_at', { mode: 'date' }),
  endedAt: timestamp('ended_at', { mode: 'date' }),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * A/B Test Assignments Table
 * Tracks which variant each user is assigned to for each test
 */
export const abTestAssignments = pgTable('ab_test_assignments', {
  id: text('id')
    .notNull()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  testId: text('test_id')
    .notNull()
    .references(() => abTests.id, { onDelete: 'cascade' }),

  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),

  variant: abVariantEnum('variant').notNull(),

  // Tracking
  impressions: integer('impressions').notNull().default(0),
  clicks: integer('clicks').notNull().default(0),
  conversions: integer('conversions').notNull().default(0),
  revenue: real('revenue').notNull().default(0),

  assignedAt: timestamp('assigned_at').defaultNow().notNull(),
  lastSeenAt: timestamp('last_seen_at', { mode: 'date' }),
});

/**
 * Integration Analytics Table
 * Aggregated daily analytics for integrations
 */
export const integrationAnalytics = pgTable('integration_analytics', {
  id: text('id')
    .notNull()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  partnerId: text('partner_id')
    .notNull()
    .references(() => partners.id, { onDelete: 'cascade' }),

  // Time period (daily aggregation)
  date: timestamp('date', { mode: 'date' }).notNull(),

  // Metrics
  impressions: integer('impressions').notNull().default(0),
  clicks: integer('clicks').notNull().default(0),
  conversions: integer('conversions').notNull().default(0),
  revenue: real('revenue').notNull().default(0),

  // Calculated metrics
  clickRate: real('click_rate'), // clicks / impressions
  conversionRate: real('conversion_rate'), // conversions / clicks

  // Breakdown by placement
  placementBreakdown: jsonb('placement_breakdown').$type<
    Record<string, { impressions: number; clicks: number; conversions: number }>
  >(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Type exports for TypeScript
export type Partner = typeof partners.$inferSelect;
export type NewPartner = typeof partners.$inferInsert;
export type PartnerType =
  | 'affiliate'
  | 'data_enrichment'
  | 'marketplace'
  | 'insurance'
  | 'moving'
  | 'storage';
export type PartnerStatus = 'active' | 'inactive' | 'pending_approval' | 'suspended';

export type UserIntegrationPreference = typeof userIntegrationPreferences.$inferSelect;
export type NewUserIntegrationPreference = typeof userIntegrationPreferences.$inferInsert;

export type LinkClick = typeof linkClicks.$inferSelect;
export type NewLinkClick = typeof linkClicks.$inferInsert;

export type AbTest = typeof abTests.$inferSelect;
export type NewAbTest = typeof abTests.$inferInsert;
export type AbTestStatus = 'draft' | 'running' | 'paused' | 'completed' | 'cancelled';
export type AbVariant = 'control' | 'variant_a' | 'variant_b';

export type AbTestAssignment = typeof abTestAssignments.$inferSelect;
export type NewAbTestAssignment = typeof abTestAssignments.$inferInsert;

export type IntegrationAnalytic = typeof integrationAnalytics.$inferSelect;
export type NewIntegrationAnalytic = typeof integrationAnalytics.$inferInsert;
