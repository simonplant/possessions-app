import { isValidUUID } from '@/lib/uuid-validation';
import { NextResponse, NextRequest } from 'next/server';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { eq, and, gte, isNull, lte, count } from 'drizzle-orm';
import { withAuth, ApiError } from '@/lib/api';
import { safeParseISO8601DateOptional } from '@/lib/validation';

/**
 * GET /api/export/estimate
 * Estimate the size of an export based on filters
 */
export const GET = withAuth(async (request: NextRequest, { userId }) => {
  const url = new URL(request.url);
  const scope = url.searchParams.get('scope') || 'all';
  const locationId = url.searchParams.get('locationId');
  if (scope === 'location' && locationId && !isValidUUID(locationId))
    return ApiError.notFound('Location');
  const category = url.searchParams.get('category');
  const dateFromParam = url.searchParams.get('dateFrom');
  const dateToParam = url.searchParams.get('dateTo');

  // Validate date parameters (SEC-010: ISO 8601 format validation)
  const dateFromResult = safeParseISO8601DateOptional(dateFromParam, { fieldName: 'dateFrom' });
  if (dateFromResult && !dateFromResult.success) {
    return ApiError.badRequest(dateFromResult.error);
  }

  const dateToResult = safeParseISO8601DateOptional(dateToParam, { fieldName: 'dateTo' });
  if (dateToResult && !dateToResult.success) {
    return ApiError.badRequest(dateToResult.error);
  }

  // Build where conditions
  const conditions = [eq(items.userId, userId), isNull(items.deletedAt)];

  if (scope === 'location' && locationId) {
    conditions.push(eq(items.currentLocationId, locationId));
  }

  if (scope === 'category' && category) {
    conditions.push(eq(items.category, category));
  }

  if (dateFromResult?.value) {
    conditions.push(gte(items.createdAt, dateFromResult.value));
  }

  if (dateToResult?.value) {
    // Add one day to include the end date fully
    const endDate = new Date(dateToResult.value);
    endDate.setDate(endDate.getDate() + 1);
    conditions.push(lte(items.createdAt, endDate));
  }

  // Get item count
  const result = await db
    .select({ count: count() })
    .from(items)
    .where(and(...conditions));

  const itemCount = result[0]?.count ?? 0;

  // Estimate file size based on format assumptions
  // CSV: ~500 bytes per item on average
  // JSON: ~800 bytes per item
  const avgBytesPerItem = 600; // Use middle estimate
  const estimatedBytes = itemCount * avgBytesPerItem;

  let estimatedSize: string;
  if (estimatedBytes < 1024) {
    estimatedSize = `${estimatedBytes} B`;
  } else if (estimatedBytes < 1024 * 1024) {
    estimatedSize = `${(estimatedBytes / 1024).toFixed(1)} KB`;
  } else {
    estimatedSize = `${(estimatedBytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  return NextResponse.json({
    data: {
      itemCount,
      estimatedSize,
    },
  });
});
