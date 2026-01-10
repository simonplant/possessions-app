import { logWarning } from '@/lib/error-logger';

/**
 * Product information returned from barcode lookup
 */
export interface ProductInfo {
  /** UPC/EAN barcode */
  barcode: string;
  /** Product name */
  name: string;
  /** Product brand (if available) */
  brand?: string;
  /** Product category */
  category?: string;
  /** Product sub-category */
  subCategory?: string;
  /** Product description */
  description?: string;
  /** Product image URL */
  imageUrl?: string;
  /** Estimated value in USD (if available) */
  estimatedValue?: number;
  /** Data source (openfoodfacts, upcitemdb, etc.) */
  source: string;
  /** Confidence score 0-1 */
  confidence: number;
}

/**
 * Result of barcode lookup operation
 */
export interface BarcodeResult {
  /** Whether lookup was successful */
  success: boolean;
  /** Product information if found */
  product?: ProductInfo;
  /** Error message if lookup failed */
  error?: string;
  /** Time taken for lookup in ms */
  lookupTimeMs: number;
}

/**
 * Barcode format type
 */
export type BarcodeFormat = 'UPC_A' | 'UPC_E' | 'EAN_13' | 'EAN_8' | 'CODE_128' | 'CODE_39' | 'UNKNOWN';

/**
 * Detected barcode from scanner
 */
export interface DetectedBarcode {
  /** Raw barcode string */
  code: string;
  /** Barcode format */
  format: BarcodeFormat;
}

// Open Food Facts API (free, no key required)
const OPEN_FOOD_FACTS_API = 'https://world.openfoodfacts.org/api/v2/product';

// UPC Item DB API (free tier, 100 requests/day)
const UPC_ITEM_DB_API = 'https://api.upcitemdb.com/prod/trial/lookup';

/**
 * Normalize barcode to standard format
 * - Strips leading zeros for UPC-A if converted from EAN-13
 * - Ensures consistent length for lookups
 */
export function normalizeBarcode(code: string): string {
  // Remove any non-numeric characters
  const cleaned = code.replace(/\D/g, '');

  // If EAN-13 starts with 0, it might be UPC-A with leading zero
  if (cleaned.length === 13 && cleaned.startsWith('0')) {
    return cleaned.substring(1); // Return as UPC-A (12 digits)
  }

  return cleaned;
}

/**
 * Detect barcode format from code string
 */
export function detectBarcodeFormat(code: string): BarcodeFormat {
  const cleaned = code.replace(/\D/g, '');
  const len = cleaned.length;

  if (len === 12) return 'UPC_A';
  if (len === 8 && cleaned.startsWith('0')) return 'UPC_E';
  if (len === 13) return 'EAN_13';
  if (len === 8) return 'EAN_8';
  if (/^[A-Z0-9]+$/.test(code)) {
    if (code.length <= 20) return 'CODE_39';
    return 'CODE_128';
  }

  return 'UNKNOWN';
}

/**
 * Validate barcode checksum
 */
export function validateBarcodeChecksum(code: string): boolean {
  const cleaned = code.replace(/\D/g, '');

  // UPC-A (12 digits) and EAN-13 (13 digits) use the same checksum algorithm
  if (cleaned.length === 12 || cleaned.length === 13) {
    const digits = cleaned.split('').map(Number);
    const checkDigit = digits.pop()!;

    let sum = 0;
    const multiplier = cleaned.length === 13 ? 1 : 3; // EAN starts with 1, UPC starts with 3

    digits.forEach((digit, index) => {
      if (index % 2 === 0) {
        sum += digit * multiplier;
      } else {
        sum += digit * (multiplier === 1 ? 3 : 1);
      }
    });

    const calculatedCheck = (10 - (sum % 10)) % 10;
    return calculatedCheck === checkDigit;
  }

  // For other formats, assume valid if numeric
  return /^\d+$/.test(cleaned);
}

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

  // Try to get the most specific category
  const tags = categoriesTags || [];
  const categoryList = categories?.split(',').map((c) => c.trim().toLowerCase()) || [];
  const allCategories = [...tags.map((t) => t.replace('en:', '').toLowerCase()), ...categoryList];

  // Map to our taxonomy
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

  // Default to Food & Beverages for Open Food Facts items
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
    'books': { category: 'Books & Media' },
    'music': { category: 'Books & Media', subCategory: 'Music' },
    'movies & tv': { category: 'Books & Media', subCategory: 'Movies' },
    'health & personal care': { category: 'Personal Care' },
    'beauty': { category: 'Personal Care', subCategory: 'Beauty' },
    'clothing': { category: 'Clothing' },
    'shoes': { category: 'Clothing', subCategory: 'Footwear' },
    'sports & outdoors': { category: 'Sports & Outdoors' },
    'grocery & gourmet food': { category: 'Food & Beverages' },
    'pet supplies': { category: 'Pet Supplies' },
    'office products': { category: 'Office Supplies' },
    'automotive': { category: 'Automotive' },
  };

  for (const [key, value] of Object.entries(categoryMap)) {
    if (lower.includes(key)) {
      return value;
    }
  }

  return { category: 'Miscellaneous' };
}

/**
 * Barcode Service
 *
 * Provides product lookup from UPC/EAN barcodes using free APIs:
 * - Open Food Facts: Best for food/beverage products
 * - UPC Item DB: General product database
 *
 * Falls back through multiple sources for best coverage
 */
export class BarcodeService {
  private lookupTimeout: number;

  constructor(options?: { timeoutMs?: number }) {
    this.lookupTimeout = options?.timeoutMs || 2000; // 2 second timeout (AC: no more than 2 seconds)
  }

  /**
   * Look up product information from barcode
   * Queries multiple databases for best coverage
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

    // Validate checksum
    if (!validateBarcodeChecksum(normalizedCode)) {
      logWarning('Barcode checksum validation failed', {
        componentName: 'BarcodeService',
        metadata: { barcode: normalizedCode },
      });
      // Continue anyway - some barcodes have invalid checksums but are still valid
    }

    // Try Open Food Facts first (best for food items, most reliable)
    try {
      const offResult = await this.lookupOpenFoodFacts(normalizedCode);
      if (offResult.success && offResult.product) {
        return {
          ...offResult,
          lookupTimeMs: Date.now() - startTime,
        };
      }
    } catch (error) {
      logWarning('Open Food Facts lookup failed', {
        componentName: 'BarcodeService',
        metadata: { barcode: normalizedCode, error: String(error) },
      });
    }

    // Try UPC Item DB as fallback
    try {
      const upcResult = await this.lookupUpcItemDb(normalizedCode);
      if (upcResult.success && upcResult.product) {
        return {
          ...upcResult,
          lookupTimeMs: Date.now() - startTime,
        };
      }
    } catch (error) {
      logWarning('UPC Item DB lookup failed', {
        componentName: 'BarcodeService',
        metadata: { barcode: normalizedCode, error: String(error) },
      });
    }

    // No results found
    return {
      success: false,
      error: 'Product not found in database',
      lookupTimeMs: Date.now() - startTime,
    };
  }

  /**
   * Look up product in Open Food Facts database
   */
  private async lookupOpenFoodFacts(barcode: string): Promise<BarcodeResult> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.lookupTimeout);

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
          confidence: 0.9, // High confidence for direct database match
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
  private async lookupUpcItemDb(barcode: string): Promise<BarcodeResult> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.lookupTimeout);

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
          estimatedValue: item.lowest_recorded_price
            ? parseFloat(item.lowest_recorded_price)
            : undefined,
          source: 'upcitemdb',
          confidence: 0.85, // Slightly lower confidence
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

// Export singleton for client-side usage
let barcodeServiceInstance: BarcodeService | null = null;

export function getBarcodeService(): BarcodeService {
  if (!barcodeServiceInstance) {
    barcodeServiceInstance = new BarcodeService();
  }
  return barcodeServiceInstance;
}
