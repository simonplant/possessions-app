import { eq, lt, or, sql } from 'drizzle-orm';
import { Database } from '@/db/client';
import {
  amazonProducts,
  AmazonProduct,
  NewAmazonProduct,
  AmazonProductData,
  AmazonOffer,
} from '@/db/schema/amazon-products';
import { logWarning, logError } from '@/lib/error-logger';
import {
  AmazonApiConfig,
  RateLimitState,
  AmazonLookupResult,
  AmazonProductInfo,
  AmazonSearchParams,
  AmazonSearchResult,
  AmazonMatchResult,
  BuyAgainContext,
  PaApiItemResponse,
  PaApiGetItemsResponse,
  PaApiSearchResponse,
} from './types';

// API endpoints by region
const API_HOSTS: Record<string, string> = {
  'us-east-1': 'webservices.amazon.com',
  'us-west-2': 'webservices.amazon.com',
  'eu-west-1': 'webservices.amazon.co.uk',
  'ap-northeast-1': 'webservices.amazon.co.jp',
};

// Cache TTL (24 hours for price accuracy)
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

// Rate limiting configuration
const MAX_BACKOFF_MS = 60 * 60 * 1000; // Max 1 hour backoff
const BASE_BACKOFF_MS = 1000; // Start with 1 second
const MAX_FAILURES_BEFORE_BACKOFF = 3;

// PA-API request resources we need
const ITEM_RESOURCES = [
  'ItemInfo.Title',
  'ItemInfo.ByLineInfo',
  'ItemInfo.Features',
  'ItemInfo.ProductInfo',
  'ItemInfo.ExternalIds',
  'ItemInfo.Classifications',
  'Images.Primary.Small',
  'Images.Primary.Medium',
  'Images.Primary.Large',
  'Offers.Listings.Price',
  'Offers.Listings.SavingBasis',
  'Offers.Listings.Availability',
  'Offers.Listings.DeliveryInfo',
  'Offers.Listings.Condition',
  'Offers.Summaries.LowestPrice',
  'CustomerReviews.Count',
  'CustomerReviews.StarRating',
  'BrowseNodeInfo.BrowseNodes',
  'ParentASIN',
];

/**
 * AmazonProductService
 *
 * Provides Amazon product data enrichment using the Product Advertising API 5.0.
 * Implements caching, rate limiting, and affiliate link generation.
 *
 * Features:
 * - Product lookup by ASIN, UPC, or search terms
 * - Database-backed caching with 24h TTL
 * - Rate limiting with exponential backoff
 * - Affiliate link generation with tracking
 * - "Buy again" workflow support
 */
export class AmazonProductService {
  private db: Database;
  private config: AmazonApiConfig | null = null;
  private lookupTimeout: number;
  private rateLimit: RateLimitState;

  constructor(
    database: Database,
    options?: {
      timeoutMs?: number;
      accessKey?: string;
      secretKey?: string;
      partnerTag?: string;
      region?: 'us-east-1' | 'us-west-2' | 'eu-west-1' | 'ap-northeast-1';
    }
  ) {
    this.db = database;
    this.lookupTimeout = options?.timeoutMs || 5000; // 5 second default for Amazon API

    // Initialize rate limiting
    this.rateLimit = {
      failures: 0,
      backoffUntil: 0,
      baseBackoffMs: BASE_BACKOFF_MS,
    };

    // Configure API if credentials provided
    const accessKey = options?.accessKey || process.env.AMAZON_PA_API_ACCESS_KEY;
    const secretKey = options?.secretKey || process.env.AMAZON_PA_API_SECRET_KEY;
    const partnerTag = options?.partnerTag || process.env.AMAZON_PARTNER_TAG;
    const region = options?.region || 'us-east-1';

    if (accessKey && secretKey && partnerTag) {
      this.config = {
        accessKey,
        secretKey,
        partnerTag,
        region,
        host: API_HOSTS[region] || API_HOSTS['us-east-1'],
      };
    }
  }

  /**
   * Check if Amazon API is configured
   */
  isConfigured(): boolean {
    return this.config !== null;
  }

  /**
   * Look up product by ASIN
   */
  async lookupByAsin(asin: string): Promise<AmazonLookupResult> {
    const startTime = Date.now();
    const normalizedAsin = asin.toUpperCase().trim();

    // Validate ASIN format (10 alphanumeric characters)
    if (!/^[A-Z0-9]{10}$/.test(normalizedAsin)) {
      return {
        success: false,
        error: 'Invalid ASIN format',
        lookupTimeMs: Date.now() - startTime,
      };
    }

    // Check cache first
    try {
      const cached = await this.getCachedProduct(normalizedAsin);
      if (cached) {
        return {
          success: true,
          product: this.cacheToProductInfo(cached),
          lookupTimeMs: Date.now() - startTime,
          cached: true,
        };
      }
    } catch (error) {
      logWarning('Amazon cache lookup failed', {
        componentName: 'AmazonProductService',
        metadata: { asin: normalizedAsin, error: String(error) },
      });
    }

    // If not configured, return error
    if (!this.config) {
      return {
        success: false,
        error: 'Amazon API not configured',
        lookupTimeMs: Date.now() - startTime,
      };
    }

    // Check rate limiting
    if (this.isRateLimited()) {
      return {
        success: false,
        error: 'Rate limited, please try again later',
        lookupTimeMs: Date.now() - startTime,
      };
    }

    // Call Amazon API
    try {
      const response = await this.callGetItems([normalizedAsin]);
      if (response.ItemsResult?.Items?.length) {
        const item = response.ItemsResult.Items[0];
        const productInfo = this.parseItemResponse(item);

        // Cache the result
        await this.cacheProduct(productInfo, item);

        // Reset rate limit on success
        this.resetRateLimit();

        return {
          success: true,
          product: productInfo,
          lookupTimeMs: Date.now() - startTime,
          cached: false,
        };
      }

      return {
        success: false,
        error: 'Product not found',
        lookupTimeMs: Date.now() - startTime,
      };
    } catch (error) {
      this.handleApiFailure(error);
      logError(error instanceof Error ? error : new Error(String(error)), {
        componentName: 'AmazonProductService',
        userAction: 'lookupByAsin',
        metadata: { asin: normalizedAsin },
      });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'API request failed',
        lookupTimeMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Look up product by UPC/EAN barcode
   */
  async lookupByBarcode(barcode: string): Promise<AmazonLookupResult> {
    const startTime = Date.now();
    const normalizedCode = barcode.replace(/[^0-9]/g, '');

    // Check cache for barcode match
    try {
      const cached = await this.getCachedProductByBarcode(normalizedCode);
      if (cached) {
        return {
          success: true,
          product: this.cacheToProductInfo(cached),
          lookupTimeMs: Date.now() - startTime,
          cached: true,
        };
      }
    } catch (error) {
      logWarning('Amazon barcode cache lookup failed', {
        componentName: 'AmazonProductService',
        metadata: { barcode: normalizedCode, error: String(error) },
      });
    }

    // Search by barcode if API is configured
    if (!this.config) {
      return {
        success: false,
        error: 'Amazon API not configured',
        lookupTimeMs: Date.now() - startTime,
      };
    }

    // Use search API with barcode as keyword
    const searchResult = await this.search({ keywords: normalizedCode, limit: 1 });
    if (searchResult.success && searchResult.products.length > 0) {
      return {
        success: true,
        product: searchResult.products[0],
        lookupTimeMs: Date.now() - startTime,
        cached: false,
      };
    }

    return {
      success: false,
      error: 'Product not found for barcode',
      lookupTimeMs: Date.now() - startTime,
    };
  }

  /**
   * Search Amazon products
   */
  async search(params: AmazonSearchParams): Promise<AmazonSearchResult> {
    const startTime = Date.now();

    if (!this.config) {
      return {
        success: false,
        products: [],
        error: 'Amazon API not configured',
        searchTimeMs: Date.now() - startTime,
      };
    }

    if (this.isRateLimited()) {
      return {
        success: false,
        products: [],
        error: 'Rate limited, please try again later',
        searchTimeMs: Date.now() - startTime,
      };
    }

    try {
      const response = await this.callSearchItems(params);

      if (response.SearchResult?.Items?.length) {
        const products = response.SearchResult.Items.map((item) => this.parseItemResponse(item));

        // Cache results
        await Promise.all(
          response.SearchResult.Items.map((item, index) =>
            this.cacheProduct(products[index], item).catch((e) =>
              logWarning('Failed to cache search result', {
                componentName: 'AmazonProductService',
                metadata: { asin: item.ASIN, error: String(e) },
              })
            )
          )
        );

        this.resetRateLimit();

        return {
          success: true,
          products,
          totalResults: response.SearchResult.TotalResultCount,
          searchTimeMs: Date.now() - startTime,
        };
      }

      return {
        success: true,
        products: [],
        totalResults: 0,
        searchTimeMs: Date.now() - startTime,
      };
    } catch (error) {
      this.handleApiFailure(error);
      logError(error instanceof Error ? error : new Error(String(error)), {
        componentName: 'AmazonProductService',
        userAction: 'search',
        metadata: { keywords: params.keywords },
      });
      return {
        success: false,
        products: [],
        error: error instanceof Error ? error.message : 'Search failed',
        searchTimeMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Match an item to an Amazon product
   */
  async matchItem(
    itemName: string,
    options?: { upc?: string; category?: string; brand?: string }
  ): Promise<AmazonMatchResult> {
    // Try UPC first if available
    if (options?.upc) {
      const upcResult = await this.lookupByBarcode(options.upc);
      if (upcResult.success && upcResult.product) {
        return {
          success: true,
          match: upcResult.product,
          confidence: 0.95,
          matchType: 'upc',
        };
      }
    }

    // Search by name
    const searchResult = await this.search({
      keywords: itemName,
      category: options?.category,
      brand: options?.brand,
      limit: 5,
    });

    if (!searchResult.success) {
      return {
        success: false,
        confidence: 0,
        matchType: 'none',
        error: searchResult.error,
      };
    }

    if (searchResult.products.length === 0) {
      return {
        success: true,
        confidence: 0,
        matchType: 'none',
      };
    }

    // Simple name matching for confidence scoring
    const normalizedItemName = itemName.toLowerCase();
    let bestMatch: AmazonProductInfo | undefined;
    let bestScore = 0;

    for (const product of searchResult.products) {
      const normalizedTitle = product.title.toLowerCase();
      const words = normalizedItemName.split(/\s+/);
      const matchedWords = words.filter((word) => normalizedTitle.includes(word));
      const score = matchedWords.length / words.length;

      if (score > bestScore) {
        bestScore = score;
        bestMatch = product;
      }
    }

    const confidence = bestScore * 0.8; // Scale to 80% max for name match

    return {
      success: true,
      match: bestMatch,
      confidence,
      matchType: 'name',
      alternatives: searchResult.products.filter((p) => p.asin !== bestMatch?.asin).slice(0, 3),
    };
  }

  /**
   * Generate affiliate link with tracking
   */
  generateAffiliateLink(asin: string, options?: { campaign?: string; placement?: string }): string {
    const partnerTag = this.config?.partnerTag || process.env.AMAZON_PARTNER_TAG || '';
    const baseUrl = `https://www.amazon.com/dp/${asin}`;

    const params = new URLSearchParams();
    if (partnerTag) {
      params.set('tag', partnerTag);
    }
    if (options?.campaign) {
      params.set('linkCode', 'll1');
      params.set('camp', options.campaign);
    }
    if (options?.placement) {
      params.set('creative', options.placement);
    }

    const queryString = params.toString();
    return queryString ? `${baseUrl}?${queryString}` : baseUrl;
  }

  /**
   * Get buy again context for an item
   */
  async getBuyAgainContext(
    itemId: string,
    itemName: string,
    options?: { asin?: string; purchasePrice?: number }
  ): Promise<BuyAgainContext | null> {
    let product: AmazonProductInfo | undefined;

    // Look up by ASIN if provided
    if (options?.asin) {
      const result = await this.lookupByAsin(options.asin);
      if (result.success) {
        product = result.product;
      }
    }

    // If no ASIN or lookup failed, try matching
    if (!product) {
      const matchResult = await this.matchItem(itemName);
      if (matchResult.success && matchResult.match && matchResult.confidence > 0.5) {
        product = matchResult.match;
      }
    }

    if (!product) {
      return null;
    }

    const affiliateUrl = this.generateAffiliateLink(product.asin, {
      campaign: 'buy-again',
      placement: 'item-detail',
    });

    return {
      itemId,
      itemName,
      asin: product.asin,
      affiliateUrl,
      currentPrice: product.currentPrice,
      lastPurchasePrice: options?.purchasePrice,
      priceDifference:
        options?.purchasePrice && product.currentPrice
          ? product.currentPrice - options.purchasePrice
          : undefined,
    };
  }

  /**
   * Get rate limit status for monitoring
   */
  getRateLimitStatus(): { isLimited: boolean; backoffEndsAt: Date | null; failures: number } {
    const isLimited = this.isRateLimited();
    return {
      isLimited,
      backoffEndsAt: isLimited ? new Date(this.rateLimit.backoffUntil) : null,
      failures: this.rateLimit.failures,
    };
  }

  /**
   * Clean up expired cache entries
   */
  async cleanupExpiredCache(): Promise<number> {
    const now = new Date();
    const result = await this.db
      .delete(amazonProducts)
      .where(lt(amazonProducts.expiresAt, now))
      .returning({ id: amazonProducts.id });
    return result.length;
  }

  /**
   * Get cache statistics
   */
  async getCacheStats(): Promise<{
    totalEntries: number;
    expiredEntries: number;
    avgHitCount: number;
  }> {
    const now = new Date();

    const stats = await this.db
      .select({
        total: sql<number>`count(*)`,
        expired: sql<number>`count(*) filter (where ${amazonProducts.expiresAt} < ${now})`,
        avgHits: sql<number>`avg(${amazonProducts.hitCount})`,
      })
      .from(amazonProducts);

    const result = stats[0] || { total: 0, expired: 0, avgHits: 0 };

    return {
      totalEntries: Number(result.total),
      expiredEntries: Number(result.expired),
      avgHitCount: Number(result.avgHits) || 0,
    };
  }

  // ==================== Private Methods ====================

  /**
   * Get cached product by ASIN
   */
  private async getCachedProduct(asin: string): Promise<AmazonProduct | null> {
    const now = new Date();

    const results = await this.db
      .select()
      .from(amazonProducts)
      .where(eq(amazonProducts.asin, asin))
      .limit(1);

    const entry = results[0];
    if (!entry || entry.expiresAt < now) {
      return null;
    }

    // Increment hit count
    await this.db
      .update(amazonProducts)
      .set({ hitCount: sql`${amazonProducts.hitCount} + 1` })
      .where(eq(amazonProducts.asin, asin));

    return entry;
  }

  /**
   * Get cached product by barcode (UPC or EAN)
   */
  private async getCachedProductByBarcode(barcode: string): Promise<AmazonProduct | null> {
    const now = new Date();

    const results = await this.db
      .select()
      .from(amazonProducts)
      .where(or(eq(amazonProducts.upc, barcode), eq(amazonProducts.ean, barcode)))
      .limit(1);

    const entry = results[0];
    if (!entry || entry.expiresAt < now) {
      return null;
    }

    // Increment hit count
    await this.db
      .update(amazonProducts)
      .set({ hitCount: sql`${amazonProducts.hitCount} + 1` })
      .where(eq(amazonProducts.id, entry.id));

    return entry;
  }

  /**
   * Cache a product
   */
  private async cacheProduct(
    productInfo: AmazonProductInfo,
    rawItem: PaApiItemResponse
  ): Promise<void> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + CACHE_TTL_MS);

    // Extract UPC/EAN from raw response
    const upcs = rawItem.ItemInfo?.ExternalIds?.UPCs?.DisplayValues;
    const eans = rawItem.ItemInfo?.ExternalIds?.EANs?.DisplayValues;
    const isbns = rawItem.ItemInfo?.ExternalIds?.ISBNs?.DisplayValues;

    // Extract category from browse nodes
    const browseNodes = rawItem.BrowseNodeInfo?.BrowseNodes;
    const category = browseNodes?.[0]?.Ancestor?.DisplayName || browseNodes?.[0]?.DisplayName;
    const subCategory = browseNodes?.[0]?.DisplayName;

    // Build product data
    const productData: AmazonProductData = {
      asin: productInfo.asin,
      title: productInfo.title,
      brand: productInfo.brand,
      description: productInfo.description,
      features: productInfo.features,
      images: {
        small: rawItem.Images?.Primary?.Small?.URL,
        medium: rawItem.Images?.Primary?.Medium?.URL,
        large: rawItem.Images?.Primary?.Large?.URL,
      },
      offers: this.extractOffers(rawItem),
      reviewCount: productInfo.reviewCount,
      rating: productInfo.rating,
      parentAsin: rawItem.ParentASIN,
    };

    const entry: NewAmazonProduct = {
      asin: productInfo.asin,
      upc: upcs?.[0],
      ean: eans?.[0],
      isbn: isbns?.[0],
      title: productInfo.title,
      brand: productInfo.brand,
      category,
      subCategory,
      imageUrl: productInfo.imageUrl,
      currentPrice: productInfo.currentPrice,
      listPrice: productInfo.listPrice,
      currency: productInfo.currency,
      availability: productInfo.availability,
      isPrime: productInfo.isPrime ? 'true' : 'false',
      detailPageUrl: productInfo.detailPageUrl,
      productData,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    };

    // Upsert - update if exists, insert if not
    await this.db
      .insert(amazonProducts)
      .values(entry)
      .onConflictDoUpdate({
        target: amazonProducts.asin,
        set: {
          upc: entry.upc,
          ean: entry.ean,
          isbn: entry.isbn,
          title: entry.title,
          brand: entry.brand,
          category: entry.category,
          subCategory: entry.subCategory,
          imageUrl: entry.imageUrl,
          currentPrice: entry.currentPrice,
          listPrice: entry.listPrice,
          currency: entry.currency,
          availability: entry.availability,
          isPrime: entry.isPrime,
          detailPageUrl: entry.detailPageUrl,
          productData: entry.productData,
          expiresAt: entry.expiresAt,
          updatedAt: entry.updatedAt,
        },
      });
  }

  /**
   * Convert cache entry to ProductInfo
   */
  private cacheToProductInfo(entry: AmazonProduct): AmazonProductInfo {
    return {
      asin: entry.asin,
      title: entry.title,
      brand: entry.brand ?? undefined,
      category: entry.category ?? undefined,
      subCategory: entry.subCategory ?? undefined,
      imageUrl: entry.imageUrl ?? undefined,
      detailPageUrl: entry.detailPageUrl ?? this.generateAffiliateLink(entry.asin),
      currentPrice: entry.currentPrice ?? undefined,
      listPrice: entry.listPrice ?? undefined,
      currency: entry.currency || 'USD',
      availability: entry.availability ?? undefined,
      isPrime: entry.isPrime === 'true',
      rating: entry.productData?.rating,
      reviewCount: entry.productData?.reviewCount,
      features: entry.productData?.features,
      description: entry.productData?.description,
    };
  }

  /**
   * Parse PA-API item response to ProductInfo
   */
  private parseItemResponse(item: PaApiItemResponse): AmazonProductInfo {
    const listing = item.Offers?.Listings?.[0];
    const summary = item.Offers?.Summaries?.find((s) => s.Condition?.Value === 'New');

    return {
      asin: item.ASIN,
      title: item.ItemInfo?.Title?.DisplayValue || 'Unknown Product',
      brand: item.ItemInfo?.ByLineInfo?.Brand?.DisplayValue,
      category: item.BrowseNodeInfo?.BrowseNodes?.[0]?.Ancestor?.DisplayName,
      subCategory: item.BrowseNodeInfo?.BrowseNodes?.[0]?.DisplayName,
      imageUrl:
        item.Images?.Primary?.Large?.URL ||
        item.Images?.Primary?.Medium?.URL ||
        item.Images?.Primary?.Small?.URL,
      detailPageUrl: item.DetailPageURL || this.generateAffiliateLink(item.ASIN),
      currentPrice: listing?.Price?.Amount || summary?.LowestPrice?.Amount,
      listPrice: listing?.SavingBasis?.Amount,
      currency: listing?.Price?.Currency || 'USD',
      availability: listing?.Availability?.Message,
      isPrime: listing?.DeliveryInfo?.IsPrimeEligible ?? false,
      rating: item.CustomerReviews?.StarRating?.Value,
      reviewCount: item.CustomerReviews?.Count,
      features: item.ItemInfo?.Features?.DisplayValues,
    };
  }

  /**
   * Extract offers from PA-API response
   */
  private extractOffers(item: PaApiItemResponse): AmazonOffer[] {
    if (!item.Offers?.Listings) {
      return [];
    }

    return item.Offers.Listings.map((listing) => ({
      price: listing.Price?.Amount || 0,
      currency: listing.Price?.Currency || 'USD',
      condition: (listing.Condition?.Value?.toLowerCase() as AmazonOffer['condition']) || 'new',
      availability: listing.Availability?.Message || 'Unknown',
      merchantName: listing.MerchantInfo?.Name,
      isPrime: listing.DeliveryInfo?.IsPrimeEligible ?? false,
      listPrice: listing.SavingBasis?.Amount,
      savingsPercent:
        listing.SavingBasis?.Amount && listing.Price?.Amount
          ? Math.round(
              ((listing.SavingBasis.Amount - listing.Price.Amount) / listing.SavingBasis.Amount) *
                100
            )
          : undefined,
    }));
  }

  /**
   * Call PA-API GetItems operation
   */
  private async callGetItems(asins: string[]): Promise<PaApiGetItemsResponse> {
    if (!this.config) {
      throw new Error('Amazon API not configured');
    }

    const payload = {
      PartnerTag: this.config.partnerTag,
      PartnerType: 'Associates',
      Marketplace: 'www.amazon.com',
      ItemIds: asins,
      Resources: ITEM_RESOURCES,
    };

    return this.signAndFetch('/paapi5/getitems', payload);
  }

  /**
   * Call PA-API SearchItems operation
   */
  private async callSearchItems(params: AmazonSearchParams): Promise<PaApiSearchResponse> {
    if (!this.config) {
      throw new Error('Amazon API not configured');
    }

    const payload: Record<string, unknown> = {
      PartnerTag: this.config.partnerTag,
      PartnerType: 'Associates',
      Marketplace: 'www.amazon.com',
      Keywords: params.keywords,
      Resources: ITEM_RESOURCES,
      ItemCount: params.limit || 10,
    };

    if (params.category) {
      payload.SearchIndex = params.category;
    }
    if (params.brand) {
      payload.Brand = params.brand;
    }
    if (params.minPrice) {
      payload.MinPrice = Math.round(params.minPrice * 100); // Convert to cents
    }
    if (params.maxPrice) {
      payload.MaxPrice = Math.round(params.maxPrice * 100);
    }
    if (params.sortBy) {
      const sortMap: Record<string, string> = {
        relevance: 'Relevance',
        price_asc: 'Price:LowToHigh',
        price_desc: 'Price:HighToLow',
        rating: 'AvgCustomerReviews',
        newest: 'NewestArrivals',
      };
      payload.SortBy = sortMap[params.sortBy] || 'Relevance';
    }

    return this.signAndFetch('/paapi5/searchitems', payload);
  }

  /**
   * Sign and execute PA-API request
   * Uses AWS Signature Version 4
   */
  private async signAndFetch<T>(path: string, payload: Record<string, unknown>): Promise<T> {
    if (!this.config) {
      throw new Error('Amazon API not configured');
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.lookupTimeout);

    try {
      const host = this.config.host;
      const region = this.config.region;
      const service = 'ProductAdvertisingAPI';
      const method = 'POST';
      const contentType = 'application/json; charset=UTF-8';
      const amzTarget = `com.amazon.paapi5.v1.ProductAdvertisingAPIv1.${path.split('/').pop()?.charAt(0).toUpperCase()}${path.split('/').pop()?.slice(1)}`;

      const now = new Date();
      const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
      const dateStamp = amzDate.substring(0, 8);

      const body = JSON.stringify(payload);

      // Create canonical request
      const canonicalUri = path;
      const canonicalQuerystring = '';
      const signedHeaders = 'content-type;host;x-amz-date;x-amz-target';

      const payloadHash = await this.sha256(body);
      const canonicalHeaders =
        `content-type:${contentType}\n` +
        `host:${host}\n` +
        `x-amz-date:${amzDate}\n` +
        `x-amz-target:${amzTarget}\n`;

      const canonicalRequest =
        method +
        '\n' +
        canonicalUri +
        '\n' +
        canonicalQuerystring +
        '\n' +
        canonicalHeaders +
        '\n' +
        signedHeaders +
        '\n' +
        payloadHash;

      // Create string to sign
      const algorithm = 'AWS4-HMAC-SHA256';
      const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
      const canonicalRequestHash = await this.sha256(canonicalRequest);
      const stringToSign = `${algorithm}\n${amzDate}\n${credentialScope}\n${canonicalRequestHash}`;

      // Calculate signature
      const signingKey = await this.getSignatureKey(
        this.config.secretKey,
        dateStamp,
        region,
        service
      );
      const signature = await this.hmacHex(signingKey, stringToSign);

      // Create authorization header
      const authorizationHeader =
        `${algorithm} Credential=${this.config.accessKey}/${credentialScope}, ` +
        `SignedHeaders=${signedHeaders}, Signature=${signature}`;

      const response = await fetch(`https://${host}${path}`, {
        method,
        signal: controller.signal,
        headers: {
          'Content-Type': contentType,
          Host: host,
          'X-Amz-Date': amzDate,
          'X-Amz-Target': amzTarget,
          Authorization: authorizationHeader,
        },
        body,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`Amazon API error: ${response.status} ${errorBody}`);
      }

      return response.json() as Promise<T>;
    } catch (error) {
      clearTimeout(timeoutId);
      if ((error as Error).name === 'AbortError') {
        throw new Error('Request timeout');
      }
      throw error;
    }
  }

  /**
   * SHA-256 hash
   */
  private async sha256(message: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(message);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  /**
   * HMAC-SHA256
   */
  private async hmac(key: ArrayBuffer, message: string): Promise<ArrayBuffer> {
    const encoder = new TextEncoder();
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      key,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    return crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message));
  }

  /**
   * HMAC-SHA256 returning hex string
   */
  private async hmacHex(key: ArrayBuffer, message: string): Promise<string> {
    const result = await this.hmac(key, message);
    return Array.from(new Uint8Array(result))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  /**
   * Get AWS Signature Key
   */
  private async getSignatureKey(
    key: string,
    dateStamp: string,
    regionName: string,
    serviceName: string
  ): Promise<ArrayBuffer> {
    const encoder = new TextEncoder();
    const keyData = encoder.encode('AWS4' + key);
    const kDate = await this.hmac(keyData.buffer.slice(keyData.byteOffset, keyData.byteOffset + keyData.byteLength), dateStamp);
    const kRegion = await this.hmac(kDate, regionName);
    const kService = await this.hmac(kRegion, serviceName);
    return this.hmac(kService, 'aws4_request');
  }

  /**
   * Check if rate limited
   */
  private isRateLimited(): boolean {
    return Date.now() < this.rateLimit.backoffUntil;
  }

  /**
   * Reset rate limit after success
   */
  private resetRateLimit(): void {
    this.rateLimit.failures = 0;
    this.rateLimit.backoffUntil = 0;
    this.rateLimit.baseBackoffMs = BASE_BACKOFF_MS;
  }

  /**
   * Handle API failure with exponential backoff
   */
  private handleApiFailure(error: unknown): void {
    this.rateLimit.failures++;

    if (this.rateLimit.failures >= MAX_FAILURES_BEFORE_BACKOFF) {
      const backoffMs = Math.min(
        this.rateLimit.baseBackoffMs *
          Math.pow(2, this.rateLimit.failures - MAX_FAILURES_BEFORE_BACKOFF),
        MAX_BACKOFF_MS
      );
      this.rateLimit.backoffUntil = Date.now() + backoffMs;

      logWarning(`Amazon API in backoff for ${backoffMs}ms after ${this.rateLimit.failures} failures`, {
        componentName: 'AmazonProductService',
        metadata: { error: String(error), backoffMs },
      });
    }
  }
}

// Singleton instance
let amazonProductServiceInstance: AmazonProductService | null = null;
let amazonProductServiceDb: Database | null = null;

/**
 * Get the AmazonProductService singleton
 */
export function getAmazonProductService(database: Database): AmazonProductService {
  if (!amazonProductServiceInstance || amazonProductServiceDb !== database) {
    amazonProductServiceInstance = new AmazonProductService(database);
    amazonProductServiceDb = database;
  }
  return amazonProductServiceInstance;
}
