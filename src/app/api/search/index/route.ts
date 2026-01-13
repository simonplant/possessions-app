import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';

// Maximum items allowed per bulk operation (prevents memory exhaustion DoS)
const BULK_OPERATION_LIMIT = 1000;

/**
 * GET /api/search/index
 * Query the search index for autocomplete
 *
 * Query params:
 * - q: string - The search query (required)
 * - limit: number (1-50, default 10)
 * - prefixOnly: boolean (default false)
 *
 * DATA-008: Search indexing - Fast full-text search
 */
export const GET = withAuth(async (request: NextRequest, { userId }) => {
  const searchParams = request.nextUrl.searchParams;
  const factory = ServiceFactory.getInstance();
  const searchIndexService = factory.getSearchIndexService();

  // Get search query
  const query = searchParams.get('q') ?? '';

  // Handle empty query
  if (!query.trim()) {
    return NextResponse.json({
      data: [],
      meta: { query: null, count: 0 },
    });
  }

  // Parse and validate limit
  const limitParam = searchParams.get('limit');
  let limit = 10;
  if (limitParam) {
    const parsedLimit = parseInt(limitParam, 10);
    if (isNaN(parsedLimit)) {
      return ApiError.badRequest('limit must be a number');
    }
    if (parsedLimit < 1 || parsedLimit > 50) {
      return ApiError.badRequest('limit must be between 1 and 50');
    }
    limit = parsedLimit;
  }

  // Parse prefixOnly flag
  const prefixOnly = searchParams.get('prefixOnly') === 'true';

  // Query the index
  const startTime = performance.now();
  const results = await searchIndexService.queryIndex(userId, query, {
    limit,
    prefixOnly,
  });
  const searchTime = performance.now() - startTime;

  return NextResponse.json({
    data: results,
    meta: {
      query,
      count: results.length,
      searchTimeMs: Math.round(searchTime * 100) / 100,
    },
  });
});

/**
 * POST /api/search/index
 * Index or re-index specific items
 *
 * Body:
 * - itemIds: string[] - Item IDs to index (optional, if omitted rebuilds all)
 *
 * DATA-008: Search indexing - Fast full-text search
 */
export const POST = withAuth(async (request: NextRequest, { userId }) => {
  const factory = ServiceFactory.getInstance();
  const searchIndexService = factory.getSearchIndexService();

  try {
    const body = await request.json();
    const { itemIds } = body as { itemIds?: string[] };

    if (itemIds && !Array.isArray(itemIds)) {
      return ApiError.badRequest('itemIds must be an array of strings');
    }

    if (itemIds && itemIds.length > 0) {
      // Index specific items
      if (itemIds.some((id) => typeof id !== 'string')) {
        return ApiError.badRequest('All itemIds must be strings');
      }

      if (itemIds.length > BULK_OPERATION_LIMIT) {
        return ApiError.badRequest(
          `Bulk operations are limited to ${BULK_OPERATION_LIMIT} items per request`
        );
      }

      const result = await searchIndexService.indexItems(itemIds);

      return NextResponse.json({
        data: {
          success: result.errors.length === 0,
          indexed: result.indexed,
          errors: result.errors,
        },
      });
    } else {
      // Rebuild entire index
      const result = await searchIndexService.rebuildIndex(userId);

      return NextResponse.json({
        data: {
          success: result.success,
          itemsIndexed: result.itemsIndexed,
          durationMs: result.durationMs,
          errors: result.errors,
        },
      });
    }
  } catch {
    return ApiError.badRequest('Invalid request body');
  }
});
