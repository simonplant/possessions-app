import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api/middleware';
import { logError } from '@/lib/error-logger';

/**
 * GET /api/products/cache
 *
 * Get product cache statistics.
 * Requires authentication (admin only in production).
 *
 * Returns:
 * - totalEntries: Total cached products
 * - expiredEntries: Number of expired entries awaiting cleanup
 * - entriesBySource: Breakdown by data source
 */
export const GET = withAuth(async () => {
  try {
    const factory = ServiceFactory.getInstance();
    const productLookupService = factory.getProductLookupService();

    const stats = await productLookupService.getCacheStats();

    return NextResponse.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    logError(error, {
      route: '/api/products/cache',
      userAction: 'getCacheStats',
    });

    return NextResponse.json(
      {
        success: false,
        error: 'Failed to retrieve cache statistics',
      },
      { status: 500 }
    );
  }
});

/**
 * DELETE /api/products/cache
 *
 * Clean up expired cache entries.
 * Requires authentication (admin only in production).
 *
 * Returns:
 * - success: boolean
 * - deletedCount: Number of entries removed
 */
export const DELETE = withAuth(async () => {
  try {
    const factory = ServiceFactory.getInstance();
    const productLookupService = factory.getProductLookupService();

    const deletedCount = await productLookupService.cleanupExpiredCache();

    return NextResponse.json({
      success: true,
      deletedCount,
      message: `Cleaned up ${deletedCount} expired cache entries`,
    });
  } catch (error) {
    logError(error, {
      route: '/api/products/cache',
      userAction: 'cleanupCache',
    });

    return NextResponse.json(
      {
        success: false,
        error: 'Failed to clean up cache',
      },
      { status: 500 }
    );
  }
});
