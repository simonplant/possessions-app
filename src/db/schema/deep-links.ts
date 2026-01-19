import {
  pgTable,
  text,
  timestamp,
  pgEnum,
  boolean,
  integer,
  jsonb,
  uuid,
  foreignKey,
} from 'drizzle-orm/pg-core';
import { users } from './users';
import { partners } from './integrations';
import { items } from './items';

/**
 * Deep Linking Schema
 * INTEG-002: Deep linking service - Generate tracked links to partners
 *
 * Provides:
 * - Partner-specific URL templates
 * - Generated deep links with inventory context
 * - Click-through tracking
 * - Link expiration and refresh handling
 * - Mobile app deep link support (iOS/Android)
 */

// Deep link platform target enum
export const deepLinkPlatformEnum = pgEnum('deep_link_platform', [
  'web', // Standard web URL
  'ios', // iOS universal link / custom scheme
  'android', // Android app link / custom scheme
  'universal', // Works across all platforms
]);

// Deep link status enum
export const deepLinkStatusEnum = pgEnum('deep_link_status', [
  'active', // Link is valid and trackable
  'expired', // Link has passed expiration
  'revoked', // Link was manually revoked
  'exhausted', // Link has reached max clicks
]);

/**
 * Partner Deep Link Templates
 * Stores URL templates for each partner with platform-specific configurations
 */
export const partnerDeepLinkTemplates = pgTable('partner_deep_link_templates', {
  id: text('id')
    .notNull()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  partnerId: text('partner_id')
    .notNull()
    .references(() => partners.id, { onDelete: 'cascade' }),

  // Template name and description
  name: text('name').notNull(), // e.g., "Product Search", "Category Browse"
  description: text('description'),

  // URL templates with placeholders
  // Placeholders: {{itemName}}, {{category}}, {{value}}, {{quantity}}, {{trackingId}}, {{affiliateId}}
  webUrlTemplate: text('web_url_template').notNull(),
  iosUrlTemplate: text('ios_url_template'), // iOS custom scheme or universal link
  androidUrlTemplate: text('android_url_template'), // Android app link

  // iOS configuration
  iosAppId: text('ios_app_id'), // App Store ID for universal links
  iosFallbackUrl: text('ios_fallback_url'), // Fallback if app not installed

  // Android configuration
  androidPackageName: text('android_package_name'), // Package name for app links
  androidFallbackUrl: text('android_fallback_url'), // Fallback if app not installed

  // Template parameters that can be included in URL
  // e.g., ["itemName", "category", "value", "dimensions"]
  supportedParams: jsonb('supported_params').$type<string[]>().default([]),

  // Whether this template requires inventory context
  requiresInventoryContext: boolean('requires_inventory_context').default(false),

  // Default expiration in hours (0 = no expiration)
  defaultExpirationHours: integer('default_expiration_hours').default(24),

  // Maximum clicks before link expires (0 = unlimited)
  maxClicksDefault: integer('max_clicks_default').default(0),

  // Active status
  isActive: boolean('is_active').default(true),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Generated Deep Links
 * Stores individual generated deep links with tracking and expiration
 */
export const generatedDeepLinks = pgTable('generated_deep_links', {
  id: text('id')
    .notNull()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  // Short code for URL-friendly links (e.g., "abc123xyz")
  shortCode: text('short_code').notNull().unique(),

  // Link ownership and partner
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),

  partnerId: text('partner_id')
    .notNull()
    .references(() => partners.id, { onDelete: 'cascade' }),

  templateId: text('template_id'),

  // The resolved URLs for each platform
  webUrl: text('web_url').notNull(),
  iosUrl: text('ios_url'),
  androidUrl: text('android_url'),

  // Link status
  status: deepLinkStatusEnum('status').notNull().default('active'),

  // Inventory context (optional)
  // Stores item data at time of link creation for attribution
  itemId: uuid('item_id').references(() => items.id, { onDelete: 'set null' }),
  inventoryContext: jsonb('inventory_context').$type<{
    itemName?: string;
    category?: string;
    subCategory?: string;
    value?: number;
    quantity?: number;
    dimensions?: { length?: number; width?: number; height?: number; unit?: string };
    weight?: { value?: number; unit?: string };
  }>(),

  // Click tracking
  clickCount: integer('click_count').default(0),
  maxClicks: integer('max_clicks').default(0), // 0 = unlimited
  lastClickedAt: timestamp('last_clicked_at', { mode: 'date' }),

  // Expiration handling
  expiresAt: timestamp('expires_at', { mode: 'date' }),
  refreshedAt: timestamp('refreshed_at', { mode: 'date' }),

  // Attribution tracking
  // Stored from IntegrationContext when link is created
  sourceType: text('source_type'), // 'item_detail', 'search_result', 'recommendation', 'share'
  sourceId: text('source_id'), // Item ID, container ID, etc.
  placement: text('placement'), // UI placement identifier
  campaignId: text('campaign_id'), // Marketing campaign ID if applicable

  // Metadata for partner conversion tracking
  affiliateParams: jsonb('affiliate_params').$type<Record<string, string>>(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: 'deep_links_template_fk',
    columns: [table.templateId],
    foreignColumns: [partnerDeepLinkTemplates.id],
  }).onDelete('set null'),
]);

/**
 * Deep Link Clicks
 * Detailed tracking of each click on a deep link
 */
export const deepLinkClicks = pgTable('deep_link_clicks', {
  id: text('id')
    .notNull()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  deepLinkId: text('deep_link_id')
    .notNull()
    .references(() => generatedDeepLinks.id, { onDelete: 'cascade' }),

  // Which platform was used
  platform: deepLinkPlatformEnum('platform').notNull(),

  // Which URL was resolved
  resolvedUrl: text('resolved_url').notNull(),

  // Device and browser info
  deviceType: text('device_type'), // 'mobile', 'tablet', 'desktop'
  userAgent: text('user_agent'),
  ipCountry: text('ip_country'), // 2-letter country code
  isAppInstalled: boolean('is_app_installed'), // For mobile, whether app was detected

  // Referrer tracking
  referrer: text('referrer'),

  // Conversion tracking (updated when conversion reported)
  conversionId: text('conversion_id'),
  conversionValue: integer('conversion_value'),
  convertedAt: timestamp('converted_at', { mode: 'date' }),

  clickedAt: timestamp('clicked_at').defaultNow().notNull(),
});

// Type exports for TypeScript
export type PartnerDeepLinkTemplate = typeof partnerDeepLinkTemplates.$inferSelect;
export type NewPartnerDeepLinkTemplate = typeof partnerDeepLinkTemplates.$inferInsert;

export type GeneratedDeepLink = typeof generatedDeepLinks.$inferSelect;
export type NewGeneratedDeepLink = typeof generatedDeepLinks.$inferInsert;
export type DeepLinkStatus = 'active' | 'expired' | 'revoked' | 'exhausted';

export type DeepLinkClick = typeof deepLinkClicks.$inferSelect;
export type NewDeepLinkClick = typeof deepLinkClicks.$inferInsert;
export type DeepLinkPlatform = 'web' | 'ios' | 'android' | 'universal';
