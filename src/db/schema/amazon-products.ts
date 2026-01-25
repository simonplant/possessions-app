import {
  pgTable,
  uuid,
  text,
  varchar,
  timestamp,
  index,
  doublePrecision,
  jsonb,
} from 'drizzle-orm/pg-core';

/**
 * Amazon Products Cache Table
 *
 * Caches Amazon Product Advertising API data for performance and cost reduction.
 * Follows the same pattern as product-cache.ts but specialized for Amazon data.
 *
 * Key features:
 * - Stores ASIN-to-product mappings
 * - TTL-based expiration (24 hours by default for price accuracy)
 * - Tracks pricing history and product availability
 * - Supports UPC/EAN to ASIN matching
 */

/**
 * Amazon product categories (simplified hierarchy)
 */
export interface AmazonBrowseNode {
  id: string;
  name: string;
  ancestors?: AmazonBrowseNode[];
}

/**
 * Amazon product offer/pricing data
 */
export interface AmazonOffer {
  price: number;
  currency: string;
  condition: 'new' | 'used' | 'refurbished' | 'collectible';
  availability: string;
  merchantName?: string;
  isPrime: boolean;
  listPrice?: number;
  savingsPercent?: number;
}

/**
 * Extended Amazon product data stored in JSONB
 */
export interface AmazonProductData {
  asin: string;
  title: string;
  brand?: string;
  manufacturer?: string;
  model?: string;
  description?: string;
  features?: string[];
  browseNodes?: AmazonBrowseNode[];
  images?: {
    small?: string;
    medium?: string;
    large?: string;
  };
  offers?: AmazonOffer[];
  reviewCount?: number;
  rating?: number;
  dimensions?: {
    length?: { value: number; unit: string };
    width?: { value: number; unit: string };
    height?: { value: number; unit: string };
    weight?: { value: number; unit: string };
  };
  relatedAsins?: string[];
  parentAsin?: string;
  variationAttributes?: Record<string, string>;
}

export const amazonProducts = pgTable(
  'amazon_products',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    // Amazon Standard Identification Number (primary lookup key)
    asin: varchar('asin', { length: 20 }).notNull().unique(),

    // Cross-reference identifiers for matching
    upc: varchar('upc', { length: 20 }),
    ean: varchar('ean', { length: 20 }),
    isbn: varchar('isbn', { length: 20 }),

    // Core product info (denormalized for quick access)
    title: varchar('title', { length: 1000 }).notNull(),
    brand: varchar('brand', { length: 255 }),
    category: varchar('category', { length: 255 }),
    subCategory: varchar('sub_category', { length: 255 }),
    imageUrl: text('image_url'),

    // Current pricing (updated on each API call)
    currentPrice: doublePrecision('current_price'),
    listPrice: doublePrecision('list_price'),
    currency: varchar('currency', { length: 10 }).default('USD'),

    // Product availability
    availability: varchar('availability', { length: 100 }),
    isPrime: text('is_prime').$type<'true' | 'false'>().default('false'),

    // Amazon product page URL (without affiliate tag - added at runtime)
    detailPageUrl: text('detail_page_url'),

    // Full product data as JSONB for flexibility
    productData: jsonb('product_data').$type<AmazonProductData>(),

    // Cache management
    hitCount: doublePrecision('hit_count').notNull().default(0),
    expiresAt: timestamp('expires_at').notNull(),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    // Performance indexes
    asinIdx: index('amazon_products_asin_idx').on(table.asin),
    upcIdx: index('amazon_products_upc_idx').on(table.upc),
    eanIdx: index('amazon_products_ean_idx').on(table.ean),
    expiresAtIdx: index('amazon_products_expires_at_idx').on(table.expiresAt),
    brandIdx: index('amazon_products_brand_idx').on(table.brand),
    categoryIdx: index('amazon_products_category_idx').on(table.category),
  })
);

/**
 * TypeScript types inferred from Drizzle schema
 */
export type AmazonProduct = typeof amazonProducts.$inferSelect;
export type NewAmazonProduct = typeof amazonProducts.$inferInsert;
