import { eq, lt, sql } from 'drizzle-orm';
import { Database } from '@/db/client';
import { productCache, ProductCacheEntry, NewProductCacheEntry } from '@/db/schema/product-cache';
import { logWarning } from '@/lib/error-logger';
import { normalizeBarcode, validateBarcodeChecksum, ProductInfo, BarcodeResult } from '@/services/barcode';

/**
 * Rate limit state for API calls
 */
interface RateLimitState {
  /** Number of consecutive failures */
  failures: number;
  /** When the backoff period ends */
  backoffUntil: number;
  /** Base backoff time in ms */
  baseBackoffMs: number;
}

/**
 * API source configuration
 */
interface ApiSource {
  name: string;
  priority: number;
  lookup: (barcode: string, timeoutMs: number) => Promise<BarcodeResult>;
  rateLimit: RateLimitState;
}

// API endpoints
const OPEN_FOOD_FACTS_API = 'https://world.openfoodfacts.org/api/v2/product';
const UPC_ITEM_DB_API = 'https://api.upcitemdb.com/prod/trial/lookup';
const BARCODE_LOOKUP_API = 'https://api.barcodelookup.com/v3/products';

// Cache TTL (30 days in milliseconds)
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// Rate limiting configuration
const MAX_BACKOFF_MS = 60 * 60 * 1000; // Max 1 hour backoff
const BASE_BACKOFF_MS = 1000; // Start with 1 second
const MAX_FAILURES_BEFORE_BACKOFF = 3;

/**
 * Map Open Food Facts category to our category taxonomy
 */
function mapOpenFoodFactsCategory(
  categories: string | undefined,
  categoriesTags: string[] | undefined
): { category?: string; subCategory?: string } {
  if (!categories && !categoriesTags?.length) {
    return {};
  }

  const tags = categoriesTags || [];
  const categoryList = categories?.split(',').map((c) => c.trim().toLowerCase()) || [];
  const allCategories = [...tags.map((t) => t.replace('en:', '').toLowerCase()), ...categoryList];

  const categoryMap: Record<string, { category: string; subCategory?: string }> = {
    beverages: { category: 'Food & Beverages', subCategory: 'Beverages' },
    drinks: { category: 'Food & Beverages', subCategory: 'Beverages' },
    'soft-drinks': { category: 'Food & Beverages', subCategory: 'Soft Drinks' },
    sodas: { category: 'Food & Beverages', subCategory: 'Soft Drinks' },
    snacks: { category: 'Food & Beverages', subCategory: 'Snacks' },
    cereals: { category: 'Food & Beverages', subCategory: 'Cereals' },
    'dairy-products': { category: 'Food & Beverages', subCategory: 'Dairy' },
    meats: { category: 'Food & Beverages', subCategory: 'Meat' },
    'fruits-vegetables': { category: 'Food & Beverages', subCategory: 'Produce' },
    'canned-foods': { category: 'Food & Beverages', subCategory: 'Canned Goods' },
    'frozen-foods': { category: 'Food & Beverages', subCategory: 'Frozen' },
    'personal-care': { category: 'Personal Care' },
    cosmetics: { category: 'Personal Care', subCategory: 'Cosmetics' },
    'household-products': { category: 'Household' },
    'cleaning-products': { category: 'Household', subCategory: 'Cleaning' },
    electronics: { category: 'Electronics' },
    toys: { category: 'Toys & Games' },
    books: { category: 'Books & Media' },
    clothing: { category: 'Clothing' },
    'pet-food': { category: 'Pet Supplies', subCategory: 'Pet Food' },
  };

  for (const cat of allCategories) {
    for (const [key, value] of Object.entries(categoryMap)) {
      if (cat.includes(key)) {
        return value;
      }
    }
  }

  return { category: 'Food & Beverages' };
}

/**
 * Map UPC Item DB category to our taxonomy
 */
function mapUpcItemDbCategory(category: string | undefined): { category?: string; subCategory?: string } {
  if (!category) {
    return {};
  }

  const lower = category.toLowerCase();
  const categoryMap: Record<string, { category: string; subCategory?: string }> = {
    electronics: { category: 'Electronics' },
    'computers & accessories': { category: 'Electronics', subCategory: 'Computers' },
    'cell phones & accessories': { category: 'Electronics', subCategory: 'Mobile Phones' },
    'tv & video': { category: 'Electronics', subCategory: 'TV & Video' },
    'home & garden': { category: 'Household' },
    'kitchen & dining': { category: 'Household', subCategory: 'Kitchen' },
    'tools & home improvement': { category: 'Tools' },
    'toys & games': { category: 'Toys & Games' },
    books: { category: 'Books & Media' },
    music: { category: 'Books & Media', subCategory: 'Music' },
    'movies & tv': { category: 'Books & Media', subCategory: 'Movies' },
    'health & personal care': { category: 'Personal Care' },
    beauty: { category: 'Personal Care', subCategory: 'Beauty' },
    clothing: { category: 'Clothing' },
    shoes: { category: 'Clothing', subCategory: 'Footwear' },
    'sports & outdoors': { category: 'Sports & Outdoors' },
    'grocery & gourmet food': { category: 'Food & Beverages' },
    'pet supplies': { category: 'Pet Supplies' },
    'office products': { category: 'Office Supplies' },
    automotive: { category: 'Automotive' },
  };

  for (const [key, value] of Object.entries(categoryMap)) {
    if (lower.includes(key)) {
      return value;
    }
  }

  return { category: 'Miscellaneous' };
}

/**
 * Map Barcode Lookup category to our taxonomy
 */
function mapBarcodeLookupCategory(category: string | undefined): { category?: string; subCategory?: string } {
  if (!category) {
    return {};
  }

  const lower = category.toLowerCase();
  const categoryMap: Record<string, { category: string; subCategory?: string }> = {
    electronics: { category: 'Electronics' },
    computers: { category: 'Electronics', subCategory: 'Computers' },
    'cell phones': { category: 'Electronics', subCategory: 'Mobile Phones' },
    'home & garden': { category: 'Household' },
    'kitchen': { category: 'Household', subCategory: 'Kitchen' },
    'tools': { category: 'Tools' },
    toys: { category: 'Toys & Games' },
    books: { category: 'Books & Media' },
    music: { category: 'Books & Media', subCategory: 'Music' },
    movies: { category: 'Books & Media', subCategory: 'Movies' },
    health: { category: 'Personal Care' },
    beauty: { category: 'Personal Care', subCategory: 'Beauty' },
    clothing: { category: 'Clothing' },
    'sports': { category: 'Sports & Outdoors' },
    food: { category: 'Food & Beverages' },
    grocery: { category: 'Food & Beverages' },
    'pet': { category: 'Pet Supplies' },
    office: { category: 'Office Supplies' },
    automotive: { category: 'Automotive' },
  };

  for (const [key, value] of Object.entries(categoryMap)) {
    if (lower.includes(key)) {
      return value;
    }
  }

  return { category: 'Miscellaneous' };
}

/**
 * ProductLookupService
 *
 * Provides product data enrichment from UPC/EAN barcodes using multiple APIs:
 * - Open Food Facts: Best for food/beverage products (free, no key required)
 * - UPC Item DB: General product database (free tier, 100 requests/day)
 * - Barcode Lookup: Fallback source (API key required)
 *
 * Features:
 * - Database-backed caching for performance
 * - Rate limiting with exponential backoff
 * - Graceful fallback through multiple sources
 * - Item enrichment with product specs
 */
export class ProductLookupService {
  private db: Database;
  private lookupTimeout: number;
  private barcodeLookupApiKey?: string;
  private apiSources: ApiSource[];

  constructor(
    database: Database,
    options?: {
      timeoutMs?: number;
      barcodeLookupApiKey?: string;
    }
  ) {
    this.db = database;
    this.lookupTimeout = options?.timeoutMs || 2000;
    this.barcodeLookupApiKey = options?.barcodeLookupApiKey || process.env.BARCODE_LOOKUP_API_KEY;

    // Initialize API sources with rate limiting state
    this.apiSources = [
      {
        name: 'openfoodfacts',
        priority: 1,
        lookup: this.lookupOpenFoodFacts.bind(this),
        rateLimit: { failures: 0, backoffUntil: 0, baseBackoffMs: BASE_BACKOFF_MS },
      },
      {
        name: 'upcitemdb',
        priority: 2,
        lookup: this.lookupUpcItemDb.bind(this),
        rateLimit: { failures: 0, backoffUntil: 0, baseBackoffMs: BASE_BACKOFF_MS },
      },
      {
        name: 'barcodelookup',
        priority: 3,
        lookup: this.lookupBarcodeLookup.bind(this),
        rateLimit: { failures: 0, backoffUntil: 0, baseBackoffMs: BASE_BACKOFF_MS },
      },
    ];
  }

  /**
   * Look up product information from barcode
   * Checks cache first, then queries APIs with fallback
   */
  async lookupProduct(barcode: string): Promise<BarcodeResult> {
    const startTime = Date.now();
    const normalizedCode = normalizeBarcode(barcode);

    // Validate barcode format
    if (!normalizedCode || normalizedCode.length < 8) {
      return {
        success: false,
        error: 'Invalid barcode format',
        lookupTimeMs: Date.now() - startTime,
      };
    }

    // Validate checksum (log warning but continue)
    if (!validateBarcodeChecksum(normalizedCode)) {
      logWarning('Barcode checksum validation failed', {
        componentName: 'ProductLookupService',
        metadata: { barcode: normalizedCode },
      });
    }

    // Check cache first
    try {
      const cached = await this.getCachedProduct(normalizedCode);
      if (cached) {
        return {
          success: true,
          product: this.cacheEntryToProductInfo(cached),
          lookupTimeMs: Date.now() - startTime,
        };
      }
    } catch (error) {
      logWarning('Cache lookup failed', {
        componentName: 'ProductLookupService',
        metadata: { barcode: normalizedCode, error: String(error) },
      });
    }

    // Query APIs in priority order with fallback
    for (const source of this.apiSources.sort((a, b) => a.priority - b.priority)) {
      // Check rate limiting
      if (this.isRateLimited(source)) {
        continue;
      }

      try {
        const result = await source.lookup(normalizedCode, this.lookupTimeout);
        if (result.success && result.product) {
          // Reset rate limit on success
          this.resetRateLimit(source);

          // Cache the result
          try {
            await this.cacheProduct(result.product);
          } catch (cacheError) {
            logWarning('Failed to cache product', {
              componentName: 'ProductLookupService',
              metadata: { barcode: normalizedCode, error: String(cacheError) },
            });
          }

          return {
            ...result,
            lookupTimeMs: Date.now() - startTime,
          };
        }
      } catch (error) {
        // Increment failure count and apply backoff if needed
        this.handleApiFailure(source, error);
        logWarning(`${source.name} lookup failed`, {
          componentName: 'ProductLookupService',
          metadata: { barcode: normalizedCode, error: String(error) },
        });
      }
    }

    // No results found
    return {
      success: false,
      error: 'Product not found in database',
      lookupTimeMs: Date.now() - startTime,
    };
  }

  /**
   * Enrich an item with product data from its barcode
   * Returns product info if barcode is valid and product found
   */
  async enrichItemFromBarcode(barcode: string): Promise<ProductInfo | null> {
    const result = await this.lookupProduct(barcode);
    if (result.success && result.product) {
      return result.product;
    }
    return null;
  }

  /**
   * Check if a barcode exists in cache
   */
  async isCached(barcode: string): Promise<boolean> {
    const normalizedCode = normalizeBarcode(barcode);
    const cached = await this.getCachedProduct(normalizedCode);
    return cached !== null;
  }

  /**
   * Manually add or update a product in cache
   */
  async cacheProduct(product: ProductInfo): Promise<void> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + CACHE_TTL_MS);

    const entry: NewProductCacheEntry = {
      barcode: product.barcode,
      name: product.name,
      brand: product.brand,
      description: product.description,
      category: product.category,
      subCategory: product.subCategory,
      imageUrl: product.imageUrl,
      estimatedValue: product.estimatedValue,
      source: product.source,
      confidence: product.confidence,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    };

    // Upsert - update if exists, insert if not
    await this.db
      .insert(productCache)
      .values(entry)
      .onConflictDoUpdate({
        target: productCache.barcode,
        set: {
          name: entry.name,
          brand: entry.brand,
          description: entry.description,
          category: entry.category,
          subCategory: entry.subCategory,
          imageUrl: entry.imageUrl,
          estimatedValue: entry.estimatedValue,
          source: entry.source,
          confidence: entry.confidence,
          expiresAt: entry.expiresAt,
          updatedAt: entry.updatedAt,
        },
      });
  }

  /**
   * Get cache statistics
   */
  async getCacheStats(): Promise<{
    totalEntries: number;
    expiredEntries: number;
    entriesBySource: Record<string, number>;
  }> {
    const now = new Date();

    // Total entries
    const totalResult = await this.db.select({ count: sql<number>`count(*)` }).from(productCache);
    const totalEntries = Number(totalResult[0]?.count || 0);

    // Expired entries
    const expiredResult = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(productCache)
      .where(lt(productCache.expiresAt, now));
    const expiredEntries = Number(expiredResult[0]?.count || 0);

    // Entries by source
    const sourceResult = await this.db
      .select({
        source: productCache.source,
        count: sql<number>`count(*)`,
      })
      .from(productCache)
      .groupBy(productCache.source);

    const entriesBySource: Record<string, number> = {};
    for (const row of sourceResult) {
      entriesBySource[row.source] = Number(row.count);
    }

    return { totalEntries, expiredEntries, entriesBySource };
  }

  /**
   * Clean up expired cache entries
   */
  async cleanupExpiredCache(): Promise<number> {
    const now = new Date();
    const result = await this.db
      .delete(productCache)
      .where(lt(productCache.expiresAt, now))
      .returning({ id: productCache.id });
    return result.length;
  }

  /**
   * Get rate limit status for monitoring
   */
  getRateLimitStatus(): Record<string, { isLimited: boolean; backoffEndsAt: Date | null; failures: number }> {
    const status: Record<string, { isLimited: boolean; backoffEndsAt: Date | null; failures: number }> = {};
    for (const source of this.apiSources) {
      const isLimited = this.isRateLimited(source);
      status[source.name] = {
        isLimited,
        backoffEndsAt: isLimited ? new Date(source.rateLimit.backoffUntil) : null,
        failures: source.rateLimit.failures,
      };
    }
    return status;
  }

  // ==================== Private Methods ====================

  /**
   * Get product from cache if valid
   */
  private async getCachedProduct(barcode: string): Promise<ProductCacheEntry | null> {
    const now = new Date();

    const results = await this.db
      .select()
      .from(productCache)
      .where(eq(productCache.barcode, barcode))
      .limit(1);

    const entry = results[0];
    if (!entry) {
      return null;
    }

    // Check if expired
    if (entry.expiresAt < now) {
      return null;
    }

    // Increment hit count
    await this.db
      .update(productCache)
      .set({ hitCount: sql`${productCache.hitCount} + 1` })
      .where(eq(productCache.barcode, barcode));

    return entry;
  }

  /**
   * Convert cache entry to ProductInfo
   */
  private cacheEntryToProductInfo(entry: ProductCacheEntry): ProductInfo {
    return {
      barcode: entry.barcode,
      name: entry.name,
      brand: entry.brand ?? undefined,
      description: entry.description ?? undefined,
      category: entry.category ?? undefined,
      subCategory: entry.subCategory ?? undefined,
      imageUrl: entry.imageUrl ?? undefined,
      estimatedValue: entry.estimatedValue ?? undefined,
      source: `${entry.source}_cached`,
      confidence: entry.confidence,
    };
  }

  /**
   * Check if API source is rate limited
   */
  private isRateLimited(source: ApiSource): boolean {
    const now = Date.now();
    return source.rateLimit.backoffUntil > now;
  }

  /**
   * Reset rate limit state after successful call
   */
  private resetRateLimit(source: ApiSource): void {
    source.rateLimit.failures = 0;
    source.rateLimit.backoffUntil = 0;
    source.rateLimit.baseBackoffMs = BASE_BACKOFF_MS;
  }

  /**
   * Handle API failure with exponential backoff
   */
  private handleApiFailure(source: ApiSource, error: unknown): void {
    source.rateLimit.failures++;

    // Only apply backoff after consecutive failures
    if (source.rateLimit.failures >= MAX_FAILURES_BEFORE_BACKOFF) {
      // Calculate exponential backoff
      const backoffMs = Math.min(
        source.rateLimit.baseBackoffMs * Math.pow(2, source.rateLimit.failures - MAX_FAILURES_BEFORE_BACKOFF),
        MAX_BACKOFF_MS
      );
      source.rateLimit.backoffUntil = Date.now() + backoffMs;

      logWarning(`API ${source.name} in backoff for ${backoffMs}ms after ${source.rateLimit.failures} failures`, {
        componentName: 'ProductLookupService',
        metadata: { error: String(error), backoffMs },
      });
    }
  }

  /**
   * Look up product in Open Food Facts database
   */
  private async lookupOpenFoodFacts(barcode: string, timeoutMs: number): Promise<BarcodeResult> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${OPEN_FOOD_FACTS_API}/${barcode}.json`, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Possessions-App/1.0 (https://possessions.app)',
        },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        return { success: false, error: 'API request failed', lookupTimeMs: 0 };
      }

      const data = await response.json();

      if (data.status !== 1 || !data.product) {
        return { success: false, error: 'Product not found', lookupTimeMs: 0 };
      }

      const product = data.product;
      const categoryInfo = mapOpenFoodFactsCategory(product.categories, product.categories_tags);

      return {
        success: true,
        product: {
          barcode,
          name: product.product_name || product.product_name_en || 'Unknown Product',
          brand: product.brands,
          description: product.generic_name || product.ingredients_text_en,
          category: categoryInfo.category,
          subCategory: categoryInfo.subCategory,
          imageUrl: product.image_url || product.image_front_url,
          source: 'openfoodfacts',
          confidence: 0.9,
        },
        lookupTimeMs: 0,
      };
    } catch (error) {
      clearTimeout(timeoutId);
      if ((error as Error).name === 'AbortError') {
        return { success: false, error: 'Request timeout', lookupTimeMs: 0 };
      }
      throw error;
    }
  }

  /**
   * Look up product in UPC Item DB
   */
  private async lookupUpcItemDb(barcode: string, timeoutMs: number): Promise<BarcodeResult> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${UPC_ITEM_DB_API}?upc=${barcode}`, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Possessions-App/1.0',
          Accept: 'application/json',
        },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        return { success: false, error: 'API request failed', lookupTimeMs: 0 };
      }

      const data = await response.json();

      if (data.code !== 'OK' || !data.items?.length) {
        return { success: false, error: 'Product not found', lookupTimeMs: 0 };
      }

      const item = data.items[0];
      const categoryInfo = mapUpcItemDbCategory(item.category);

      return {
        success: true,
        product: {
          barcode,
          name: item.title || 'Unknown Product',
          brand: item.brand,
          description: item.description,
          category: categoryInfo.category,
          subCategory: categoryInfo.subCategory,
          imageUrl: item.images?.[0],
          estimatedValue: item.lowest_recorded_price ? parseFloat(item.lowest_recorded_price) : undefined,
          source: 'upcitemdb',
          confidence: 0.85,
        },
        lookupTimeMs: 0,
      };
    } catch (error) {
      clearTimeout(timeoutId);
      if ((error as Error).name === 'AbortError') {
        return { success: false, error: 'Request timeout', lookupTimeMs: 0 };
      }
      throw error;
    }
  }

  /**
   * Look up product in Barcode Lookup API (fallback)
   */
  private async lookupBarcodeLookup(barcode: string, timeoutMs: number): Promise<BarcodeResult> {
    // Skip if no API key configured
    if (!this.barcodeLookupApiKey) {
      return { success: false, error: 'Barcode Lookup API key not configured', lookupTimeMs: 0 };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const url = new URL(BARCODE_LOOKUP_API);
      url.searchParams.set('barcode', barcode);
      url.searchParams.set('key', this.barcodeLookupApiKey);

      const response = await fetch(url.toString(), {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Possessions-App/1.0',
          Accept: 'application/json',
        },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        // Handle rate limiting specifically
        if (response.status === 429) {
          throw new Error('Rate limit exceeded');
        }
        return { success: false, error: 'API request failed', lookupTimeMs: 0 };
      }

      const data = await response.json();

      if (!data.products?.length) {
        return { success: false, error: 'Product not found', lookupTimeMs: 0 };
      }

      const product = data.products[0];
      const categoryInfo = mapBarcodeLookupCategory(product.category);

      return {
        success: true,
        product: {
          barcode,
          name: product.title || product.product_name || 'Unknown Product',
          brand: product.brand,
          description: product.description,
          category: categoryInfo.category,
          subCategory: categoryInfo.subCategory,
          imageUrl: product.images?.[0],
          estimatedValue: product.stores?.[0]?.price ? parseFloat(product.stores[0].price) : undefined,
          source: 'barcodelookup',
          confidence: 0.8,
        },
        lookupTimeMs: 0,
      };
    } catch (error) {
      clearTimeout(timeoutId);
      if ((error as Error).name === 'AbortError') {
        return { success: false, error: 'Request timeout', lookupTimeMs: 0 };
      }
      throw error;
    }
  }
}

// Singleton instance for consistent state
let productLookupServiceInstance: ProductLookupService | null = null;
let productLookupServiceDb: Database | null = null;

/**
 * Get the ProductLookupService singleton
 * Note: Requires a database instance to be set first via initProductLookupService
 */
export function getProductLookupService(database: Database): ProductLookupService {
  if (!productLookupServiceInstance || productLookupServiceDb !== database) {
    productLookupServiceInstance = new ProductLookupService(database);
    productLookupServiceDb = database;
  }
  return productLookupServiceInstance;
}
