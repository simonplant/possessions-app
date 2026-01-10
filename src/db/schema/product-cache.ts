import { pgTable, uuid, text, varchar, integer, timestamp, index, doublePrecision } from 'drizzle-orm/pg-core';

/**
 * Product Cache Table
 *
 * Caches product data from external UPC/EAN lookup APIs to improve
 * performance and reduce external API calls.
 *
 * Key features:
 * - Stores barcode-to-product mappings from multiple sources
 * - TTL-based expiration (default 30 days)
 * - Tracks data source and confidence
 * - Stores product metadata (name, brand, category, image)
 *
 * Sources:
 * - openfoodfacts: Open Food Facts API (food/beverages)
 * - upcitemdb: UPC Item DB API (general products)
 * - barcodelookup: Barcode Lookup API (fallback)
 * - manual: User-provided data
 */
export const productCache = pgTable(
  'product_cache',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    // Barcode identifier
    /** UPC/EAN barcode (normalized) */
    barcode: varchar('barcode', { length: 20 }).notNull().unique(),

    // Product information
    /** Product name */
    name: varchar('name', { length: 500 }).notNull(),
    /** Brand name */
    brand: varchar('brand', { length: 255 }),
    /** Product description */
    description: text('description'),
    /** Product category */
    category: varchar('category', { length: 100 }),
    /** Product sub-category */
    subCategory: varchar('sub_category', { length: 100 }),
    /** Product image URL */
    imageUrl: text('image_url'),
    /** Estimated value in USD */
    estimatedValue: doublePrecision('estimated_value'),

    // Metadata
    /** Data source (openfoodfacts, upcitemdb, barcodelookup, manual) */
    source: varchar('source', { length: 50 }).notNull(),
    /** Confidence score 0-1 */
    confidence: doublePrecision('confidence').notNull().default(0.5),

    // Cache management
    /** Number of times this cache entry was accessed */
    hitCount: integer('hit_count').notNull().default(0),
    /** When the cache entry expires (default 30 days from creation) */
    expiresAt: timestamp('expires_at').notNull(),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    // Performance indexes
    barcodeIdx: index('product_cache_barcode_idx').on(table.barcode),
    expiresAtIdx: index('product_cache_expires_at_idx').on(table.expiresAt),
    sourceIdx: index('product_cache_source_idx').on(table.source),
  })
);

/**
 * TypeScript types inferred from Drizzle schema
 */
export type ProductCacheEntry = typeof productCache.$inferSelect;
export type NewProductCacheEntry = typeof productCache.$inferInsert;
