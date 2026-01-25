import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { logError, logWarning } from '@/lib/error-logger';
import type { AmazonSearchResult, AmazonSearchParams } from '@/services/amazon-product/types';

/**
 * GET /api/amazon/search
 *
 * Search Amazon products by keywords, category, or brand.
 * Uses Product Advertising API 5.0 with caching and rate limiting.
 *
 * Query params:
 * - keywords: Search keywords (required)
 * - category: Amazon search index/category (optional)
 * - brand: Filter by brand (optional)
 * - minPrice: Minimum price filter in dollars (optional)
 * - maxPrice: Maximum price filter in dollars (optional)
 * - sortBy: Sort order - relevance, price_asc, price_desc, rating, newest (optional)
 * - limit: Number of results to return, max 10 (optional, default 10)
 *
 * Returns:
 * - success: boolean
 * - products: Array of Amazon product info
 * - totalResults: Total number of matching products
 * - error: Error message if search failed
 * - searchTimeMs: Time taken for search
 */
export async function GET(request: NextRequest): Promise<NextResponse<AmazonSearchResult>> {
  const searchParams = request.nextUrl.searchParams;
  const keywords = searchParams.get('keywords');
  const category = searchParams.get('category');
  const brand = searchParams.get('brand');
  const minPrice = searchParams.get('minPrice');
  const maxPrice = searchParams.get('maxPrice');
  const sortBy = searchParams.get('sortBy') as AmazonSearchParams['sortBy'];
  const limit = searchParams.get('limit');

  if (!keywords) {
    return NextResponse.json(
      {
        success: false,
        products: [],
        error: 'Missing keywords parameter',
        searchTimeMs: 0,
      },
      { status: 400 }
    );
  }

  try {
    const factory = ServiceFactory.getInstance();
    const amazonService = factory.getAmazonProductService();

    const params: AmazonSearchParams = {
      keywords,
      category: category ?? undefined,
      brand: brand ?? undefined,
      minPrice: minPrice ? parseFloat(minPrice) : undefined,
      maxPrice: maxPrice ? parseFloat(maxPrice) : undefined,
      sortBy: sortBy ?? undefined,
      limit: limit ? Math.min(parseInt(limit, 10), 10) : 10,
    };

    const result = await amazonService.search(params);

    // Log empty results for analytics
    if (result.success && result.products.length === 0) {
      logWarning(`Amazon search returned no results: ${keywords}`, {
        route: '/api/amazon/search',
        metadata: { keywords, category, brand, searchTimeMs: result.searchTimeMs },
      });
    }

    return NextResponse.json(result);
  } catch (error) {
    logError(error, {
      route: '/api/amazon/search',
      userAction: 'searchAmazonProducts',
      metadata: { keywords, category, brand },
    });

    return NextResponse.json(
      {
        success: false,
        products: [],
        error: 'Internal server error during Amazon search',
        searchTimeMs: 0,
      },
      { status: 500 }
    );
  }
}
