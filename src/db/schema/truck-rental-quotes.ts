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
} from 'drizzle-orm/pg-core';
import { movingProjects } from './moving-projects';

/**
 * Truck Rental Quotes Schema
 * MOV-INT-001: Truck rental integration - U-Haul, Penske, Budget quotes
 *
 * Stores quotes from truck rental providers for moving projects.
 * Supports affiliate deep linking for booking conversions.
 */

// Truck size enum based on standard rental categories
export const truckSizeEnum = pgEnum('truck_size', [
  '10ft', // Cargo van / small truck - studio/1BR
  '12ft', // Small truck - 1BR apartment
  '15ft', // Medium truck - 1-2BR apartment
  '17ft', // Medium truck - 2BR apartment
  '20ft', // Large truck - 2-3BR home
  '22ft', // Large truck - 3BR home
  '26ft', // Extra large - 3-4BR home
]);

// Rental provider enum
export const rentalProviderEnum = pgEnum('rental_provider', ['uhaul', 'penske', 'budget']);

/**
 * Truck Rental Quotes Table
 * Stores fetched quotes from rental providers
 */
export const truckRentalQuotes = pgTable('truck_rental_quotes', {
  id: uuid('id').defaultRandom().primaryKey(),

  // Link to moving project
  projectId: uuid('project_id')
    .notNull()
    .references(() => movingProjects.id, { onDelete: 'cascade' }),

  // Provider info
  provider: rentalProviderEnum('provider').notNull(),
  providerQuoteId: text('provider_quote_id'), // External reference ID from provider

  // Truck details
  truckSize: truckSizeEnum('truck_size').notNull(),
  truckDescription: text('truck_description'), // e.g., "26ft Moving Truck"

  // Pricing
  basePrice: numeric('base_price', { precision: 10, scale: 2 }).notNull(),
  mileageRate: numeric('mileage_rate', { precision: 6, scale: 2 }), // per mile charge
  estimatedMiles: integer('estimated_miles'),
  insurancePrice: numeric('insurance_price', { precision: 10, scale: 2 }),
  totalPrice: numeric('total_price', { precision: 10, scale: 2 }).notNull(),
  currency: varchar('currency', { length: 3 }).default('USD').notNull(),

  // Pickup/Dropoff
  pickupLocationName: text('pickup_location_name'),
  pickupAddress: text('pickup_address'),
  dropoffLocationName: text('dropoff_location_name'),
  dropoffAddress: text('dropoff_address'),
  pickupDate: timestamp('pickup_date', { mode: 'date' }),
  dropoffDate: timestamp('dropoff_date', { mode: 'date' }),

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

  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Type exports
 */
export type TruckRentalQuote = typeof truckRentalQuotes.$inferSelect;
export type NewTruckRentalQuote = typeof truckRentalQuotes.$inferInsert;
export type TruckSize = '10ft' | '12ft' | '15ft' | '17ft' | '20ft' | '22ft' | '26ft';
export type RentalProvider = 'uhaul' | 'penske' | 'budget';

/**
 * Truck size recommendations based on container/box count
 */
export const TRUCK_SIZE_RECOMMENDATIONS: Record<
  TruckSize,
  { minBoxes: number; maxBoxes: number; description: string; rooms: string }
> = {
  '10ft': {
    minBoxes: 0,
    maxBoxes: 20,
    description: 'Cargo Van / Small Truck',
    rooms: 'Studio or 1 small room',
  },
  '12ft': {
    minBoxes: 21,
    maxBoxes: 40,
    description: 'Small Moving Truck',
    rooms: '1-bedroom apartment',
  },
  '15ft': {
    minBoxes: 41,
    maxBoxes: 60,
    description: 'Medium Moving Truck',
    rooms: '1-2 bedroom apartment',
  },
  '17ft': {
    minBoxes: 61,
    maxBoxes: 80,
    description: 'Medium-Large Moving Truck',
    rooms: '2-bedroom apartment',
  },
  '20ft': {
    minBoxes: 81,
    maxBoxes: 120,
    description: 'Large Moving Truck',
    rooms: '2-3 bedroom home',
  },
  '22ft': {
    minBoxes: 121,
    maxBoxes: 160,
    description: 'Large Moving Truck',
    rooms: '3-bedroom home',
  },
  '26ft': {
    minBoxes: 161,
    maxBoxes: 999,
    description: 'Extra Large Moving Truck',
    rooms: '3-4+ bedroom home',
  },
};
