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
 * Labor Quotes Schema
 * MOV-INT-002: Moving labor integration - HireAHelper, Dolly, TaskRabbit
 *
 * Stores quotes from labor helper providers for moving projects.
 * Supports affiliate deep linking for booking conversions.
 */

// Labor provider enum
export const laborProviderEnum = pgEnum('labor_provider', [
  'hireahelper',
  'dolly',
  'taskrabbit',
]);

/**
 * Labor Quotes Table
 * Stores fetched quotes from labor helper providers
 */
export const laborQuotes = pgTable('labor_quotes', {
  id: uuid('id').defaultRandom().primaryKey(),

  // Link to moving project
  projectId: uuid('project_id')
    .notNull()
    .references(() => movingProjects.id, { onDelete: 'cascade' }),

  // Provider info
  provider: laborProviderEnum('provider').notNull(),
  providerQuoteId: text('provider_quote_id'), // External reference ID from provider

  // Labor details
  laborHoursEstimated: numeric('labor_hours_estimated', { precision: 4, scale: 1 }).notNull(),
  laborersNeeded: integer('laborers_needed').notNull(),
  laborerDescription: text('laborer_description'), // e.g., "2 professional movers"

  // Pricing
  hourlyRate: numeric('hourly_rate', { precision: 10, scale: 2 }), // per hour per laborer
  minimumHours: numeric('minimum_hours', { precision: 4, scale: 1 }), // minimum job hours
  travelFee: numeric('travel_fee', { precision: 10, scale: 2 }),
  totalPrice: numeric('total_price', { precision: 10, scale: 2 }).notNull(),
  currency: text('currency').default('USD').notNull(),

  // Job context - captured at quote time
  itemCount: integer('item_count'),
  estimatedWeight: numeric('estimated_weight', { precision: 10, scale: 2 }), // lbs
  containerCount: integer('container_count'),

  // Service details
  serviceType: text('service_type'), // 'loading', 'unloading', 'full_move', 'packing'
  serviceDescription: text('service_description'),

  // Location info
  zipCode: text('zip_code'),
  moveDate: timestamp('move_date', { mode: 'date' }),

  // Availability
  isAvailable: boolean('is_available').default(true).notNull(),
  availabilityMessage: text('availability_message'),

  // Affiliate deep link for booking
  bookingUrl: text('booking_url'),
  affiliateParams: jsonb('affiliate_params').$type<Record<string, string>>(),

  // Quote validity
  quotedAt: timestamp('quoted_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at'),

  // Tracking
  isSelected: boolean('is_selected').default(false).notNull(), // User selected this quote
  clickedAt: timestamp('clicked_at'), // When user clicked booking link
  bookedAt: timestamp('booked_at'), // When booking was confirmed (conversion)

  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Type exports
 */
export type LaborQuote = typeof laborQuotes.$inferSelect;
export type NewLaborQuote = typeof laborQuotes.$inferInsert;
export type LaborProvider = 'hireahelper' | 'dolly' | 'taskrabbit';

/**
 * Labor hours estimation constants
 * Based on industry standards for moving labor
 */
export const LABOR_ESTIMATION_CONSTANTS = {
  // Base hours per laborer type
  ITEMS_PER_HOUR_PER_LABORER: 15, // Average items moved per hour per person
  LBS_PER_HOUR_PER_LABORER: 400, // Average weight capacity per hour per person

  // Minimum labor requirements
  MIN_LABORERS: 2,
  MAX_LABORERS: 6,
  MIN_HOURS: 2,

  // Laborer scaling thresholds
  LABORER_THRESHOLDS: [
    { maxItems: 50, maxWeight: 1000, laborers: 2 },
    { maxItems: 100, maxWeight: 2500, laborers: 3 },
    { maxItems: 200, maxWeight: 5000, laborers: 4 },
    { maxItems: 400, maxWeight: 10000, laborers: 5 },
    { maxItems: Infinity, maxWeight: Infinity, laborers: 6 },
  ],

  // Provider-specific rate multipliers (simulated)
  PROVIDER_RATES: {
    hireahelper: { baseHourlyRate: 35, travelFee: 0 },
    dolly: { baseHourlyRate: 40, travelFee: 20 },
    taskrabbit: { baseHourlyRate: 45, travelFee: 0 },
  } as Record<LaborProvider, { baseHourlyRate: number; travelFee: number }>,
} as const;

/**
 * Provider information for display
 */
export const LABOR_PROVIDER_INFO: Record<
  LaborProvider,
  {
    name: string;
    description: string;
    features: string[];
    websiteUrl: string;
  }
> = {
  hireahelper: {
    name: 'HireAHelper',
    description: 'Vetted local moving labor on demand',
    features: ['Hourly pricing', 'Background-checked helpers', 'Damage protection available'],
    websiteUrl: 'https://www.hireahelper.com',
  },
  dolly: {
    name: 'Dolly',
    description: 'On-demand moving and delivery',
    features: ['Fixed pricing', 'App-based booking', 'Trucks available'],
    websiteUrl: 'https://www.dolly.com',
  },
  taskrabbit: {
    name: 'TaskRabbit',
    description: 'Same-day movers and helpers',
    features: ['Flexible scheduling', 'Rating system', 'Chat with Tasker'],
    websiteUrl: 'https://www.taskrabbit.com',
  },
};
