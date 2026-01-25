import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { logError, logWarning } from '@/lib/error-logger';
import type { AmazonLookupResult } from '@/services/amazon-product/types';

/**
 * Rate limit status type
 */
interface RateLimitStatus {
  isLimited: boolean;
  backoffEndsAt: Date | null;
  failures: number;
}

/**
 * GET /api/amazon/lookup
 *
 * Look up Amazon product information by ASIN or barcode (UPC/EAN).
 * Uses Product Advertising API 5.0 with caching and rate limiting.
 *
 * Query params:
 * - asin: Amazon Standard Identification Number (10 characters)
 * - barcode: UPC/EAN barcode to match (alternative to asin)
 * - includeStatus: Include rate limit status in response (optional)
 *
 * Returns:
 * - success: boolean
 * - product: Amazon product info if found
 * - error: Error message if not found
 * - lookupTimeMs: Time taken for lookup
 * - cached: Whether result came from cache
 */
export async function GET(request: NextRequest): Promise<NextResponse<AmazonLookupResult & { rateLimitStatus?: RateLimitStatus }>> {
  const searchParams = request.nextUrl.searchParams;
  const asin = searchParams.get('asin');
  const barcode = searchParams.get('barcode');
  const includeStatus = searchParams.get('includeStatus') === 'true';

  if (!asin && !barcode) {
    return NextResponse.json(
      {
        success: false,
        error: 'Missing asin or barcode parameter',
        lookupTimeMs: 0,
      },
      { status: 400 }
    );
  }

  try {
    const factory = ServiceFactory.getInstance();
    const amazonService = factory.getAmazonProductService();

    let result: AmazonLookupResult;

    if (asin) {
      result = await amazonService.lookupByAsin(asin);
    } else {
      result = await amazonService.lookupByBarcode(barcode!);
    }

    // Build response with optional status
    const response: AmazonLookupResult & { rateLimitStatus?: RateLimitStatus } = { ...result };

    if (includeStatus) {
      response.rateLimitStatus = amazonService.getRateLimitStatus();
    }

    // Log not-found for analytics
    if (!result.success) {
      logWarning(`Amazon product not found: ${asin || barcode}`, {
        route: '/api/amazon/lookup',
        metadata: { asin, barcode, lookupTimeMs: result.lookupTimeMs },
      });
    }

    return NextResponse.json(response);
  } catch (error) {
    logError(error, {
      route: '/api/amazon/lookup',
      userAction: 'lookupAmazonProduct',
      metadata: { asin, barcode },
    });

    return NextResponse.json(
      {
        success: false,
        error: 'Internal server error during Amazon lookup',
        lookupTimeMs: 0,
      },
      { status: 500 }
    );
  }
}
