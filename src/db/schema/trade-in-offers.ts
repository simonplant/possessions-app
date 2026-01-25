import {
  pgTable,
  text,
  timestamp,
  uuid,
  numeric,
  pgEnum,
  jsonb,
} from 'drizzle-orm/pg-core';
import { items } from './items';

/**
 * Trade-In Offers Schema
 * SELL-INT-007: Electronics trade-in - Apple, Best Buy, Gazelle
 *
 * Stores trade-in value offers from partners for electronics items.
 * Supports affiliate deep linking for trade-in conversions.
 */

// Trade-in provider enum
export const tradeInProviderEnum = pgEnum('trade_in_provider', ['apple', 'bestbuy', 'gazelle']);

// Trade-in offer status
export const tradeInStatusEnum = pgEnum('trade_in_status', [
  'pending', // Offer fetched, awaiting user action
  'accepted', // User accepted and started trade-in process
  'completed', // Trade-in completed, item disposed
  'expired', // Offer expired
  'declined', // User declined the offer
]);

/**
 * Trade-In Offers Table
 * Stores fetched trade-in value offers from partners
 */
export const tradeInOffers = pgTable('trade_in_offers', {
  id: uuid('id').defaultRandom().primaryKey(),

  // Link to item being traded
  itemId: uuid('item_id')
    .notNull()
    .references(() => items.id, { onDelete: 'cascade' }),

  // Provider info
  provider: tradeInProviderEnum('provider').notNull(),
  providerOfferId: text('provider_offer_id'), // External reference ID from provider

  // Device identification for trade-in matching
  deviceType: text('device_type'), // e.g., "iPhone", "MacBook", "iPad"
  deviceModel: text('device_model'), // e.g., "iPhone 15 Pro", "MacBook Air M2"
  deviceCondition: text('device_condition'), // e.g., "good", "fair", "poor"
  storageCapacity: text('storage_capacity'), // e.g., "256GB", "512GB"

  // Pricing
  offerValue: numeric('offer_value', { precision: 10, scale: 2 }).notNull(),
  currency: text('currency').default('USD').notNull(),
  valueBreakdown: jsonb('value_breakdown').$type<{
    baseValue?: number;
    conditionAdjustment?: number;
    promotionalBonus?: number;
  }>(),

  // Status tracking
  status: tradeInStatusEnum('status').default('pending').notNull(),

  // Trade-in method
  tradeInMethod: text('trade_in_method'), // "mail-in", "in-store", "online"

  // Affiliate deep link for trade-in process
  tradeInUrl: text('trade_in_url'),
  affiliateParams: jsonb('affiliate_params').$type<Record<string, string>>(),

  // Offer validity
  offeredAt: timestamp('offered_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at'),

  // User actions
  clickedAt: timestamp('clicked_at'), // When user clicked trade-in link
  acceptedAt: timestamp('accepted_at'), // When user accepted offer
  completedAt: timestamp('completed_at'), // When trade-in was completed
  actualValueReceived: numeric('actual_value_received', { precision: 10, scale: 2 }), // Final value if different

  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Type exports
 */
export type TradeInOffer = typeof tradeInOffers.$inferSelect;
export type NewTradeInOffer = typeof tradeInOffers.$inferInsert;
export type TradeInProvider = 'apple' | 'bestbuy' | 'gazelle';
export type TradeInStatus = 'pending' | 'accepted' | 'completed' | 'expired' | 'declined';

/**
 * Device categories eligible for trade-in at each provider
 */
export const TRADE_IN_ELIGIBLE_CATEGORIES: Record<
  TradeInProvider,
  {
    name: string;
    categories: string[];
    deviceTypes: string[];
    logoUrl: string;
    websiteUrl: string;
  }
> = {
  apple: {
    name: 'Apple Trade In',
    categories: ['Electronics'],
    deviceTypes: ['iPhone', 'iPad', 'Mac', 'Apple Watch', 'AirPods'],
    logoUrl: '/partners/apple-trade-in.svg',
    websiteUrl: 'https://www.apple.com/shop/trade-in',
  },
  bestbuy: {
    name: 'Best Buy Trade-In',
    categories: ['Electronics'],
    deviceTypes: [
      'iPhone',
      'Samsung Galaxy',
      'Google Pixel',
      'iPad',
      'Tablets',
      'Laptops',
      'MacBook',
      'Gaming Consoles',
      'PlayStation',
      'Xbox',
      'Nintendo Switch',
      'Cameras',
      'Smartwatches',
    ],
    logoUrl: '/partners/bestbuy-trade-in.svg',
    websiteUrl: 'https://www.bestbuy.com/trade-in',
  },
  gazelle: {
    name: 'Gazelle',
    categories: ['Electronics'],
    deviceTypes: [
      'iPhone',
      'Samsung Galaxy',
      'Google Pixel',
      'iPad',
      'MacBook',
      'iMac',
      'Apple Watch',
      'Surface',
      'Laptops',
    ],
    logoUrl: '/partners/gazelle.svg',
    websiteUrl: 'https://www.gazelle.com',
  },
};

/**
 * Condition descriptions for trade-in value estimation
 */
export const TRADE_IN_CONDITIONS = {
  excellent: {
    label: 'Excellent',
    description: 'Like new, no visible wear, fully functional',
    valueMultiplier: 1.0,
  },
  good: {
    label: 'Good',
    description: 'Minor wear, fully functional, no cracks or damage',
    valueMultiplier: 0.85,
  },
  fair: {
    label: 'Fair',
    description: 'Visible wear, scratches, fully functional',
    valueMultiplier: 0.65,
  },
  poor: {
    label: 'Poor',
    description: 'Significant wear, may have minor functional issues',
    valueMultiplier: 0.35,
  },
  broken: {
    label: 'Broken',
    description: 'Major damage or not functional',
    valueMultiplier: 0.1,
  },
} as const;

export type TradeInCondition = keyof typeof TRADE_IN_CONDITIONS;
