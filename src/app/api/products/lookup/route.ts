import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { logError, logWarning } from '@/lib/error-logger';
import type { BarcodeResult, ProductInfo } from '@/services/barcode';

/**
 * Response type for product lookup API
 */
interface ProductLookupResponse extends BarcodeResult {
  /** Whether result came from cache */
  cached?: boolean;
  /** Rate limit status for monitoring */
  rateLimitStatus?: Record<string, { isLimited: boolean; failures: number }>;
}

/**
 * GET /api/products/lookup
 *
 * Look up product information from a barcode (UPC/EAN) with caching and enrichment.
 * Uses multiple APIs (Open Food Facts, UPCitemdb, Barcode Lookup) with fallback.
 *
 * Query params:
 * - code: The barcode string to look up (required)
 * - includeStatus: Include rate limit status in response (optional, default false)
 *
 * Returns:
 * - success: boolean
 * - product: Product information if found
 * - error: Error message if not found
 * - lookupTimeMs: Time taken for lookup
 * - cached: Whether result came from cache
 */
export async function GET(request: NextRequest): Promise<NextResponse<ProductLookupResponse>> {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');
  const includeStatus = searchParams.get('includeStatus') === 'true';

  if (!code) {
    return NextResponse.json(
      {
        success: false,
        error: 'Missing barcode code parameter',
        lookupTimeMs: 0,
      },
      { status: 400 }
    );
  }

  try {
    const factory = ServiceFactory.getInstance();
    const productLookupService = factory.getProductLookupService();

    // Check if result is from cache
    const wasCached = await productLookupService.isCached(code);
    const result = await productLookupService.lookupProduct(code);

    // Build response
    const response: ProductLookupResponse = {
      ...result,
      cached: result.success && wasCached,
    };

    // Optionally include rate limit status
    if (includeStatus) {
      const status = productLookupService.getRateLimitStatus();
      response.rateLimitStatus = {};
      for (const [source, info] of Object.entries(status)) {
        response.rateLimitStatus[source] = {
          isLimited: info.isLimited,
          failures: info.failures,
        };
      }
    }

    // Log for analytics
    if (result.success && result.product) {
      console.log(
        `[Product] Found: ${result.product.name} (${result.product.source}${wasCached ? ', cached' : ''}) in ${result.lookupTimeMs}ms`
      );
    } else {
      logWarning(`Product not found: ${code}`, {
        route: '/api/products/lookup',
        metadata: { code, lookupTimeMs: result.lookupTimeMs },
      });
    }

    return NextResponse.json(response);
  } catch (error) {
    logError(error, {
      route: '/api/products/lookup',
      userAction: 'lookupProduct',
      metadata: { code },
    });

    return NextResponse.json(
      {
        success: false,
        error: 'Internal server error during product lookup',
        lookupTimeMs: 0,
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/products/lookup
 *
 * Manually add or update a product in the cache.
 * Useful for adding products not found in external databases.
 *
 * Body:
 * - product: ProductInfo object to cache
 *
 * Returns:
 * - success: boolean
 * - message: Success/error message
 */
export async function POST(request: NextRequest): Promise<NextResponse<{ success: boolean; message: string }>> {
  try {
    const body = await request.json();
    const product = body.product as ProductInfo | undefined;

    if (!product || !product.barcode || !product.name) {
      return NextResponse.json(
        {
          success: false,
          message: 'Missing required fields: barcode and name are required',
        },
        { status: 400 }
      );
    }

    // Ensure source and confidence are set
    const productToCache: ProductInfo = {
      ...product,
      source: product.source || 'manual',
      confidence: product.confidence || 0.7,
    };

    const factory = ServiceFactory.getInstance();
    const productLookupService = factory.getProductLookupService();

    await productLookupService.cacheProduct(productToCache);

    return NextResponse.json({
      success: true,
      message: `Product ${product.barcode} cached successfully`,
    });
  } catch (error) {
    logError(error, {
      route: '/api/products/lookup',
      userAction: 'cacheProduct',
    });

    return NextResponse.json(
      {
        success: false,
        message: 'Internal server error while caching product',
      },
      { status: 500 }
    );
  }
}
