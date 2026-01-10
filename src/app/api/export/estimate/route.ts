import { NextResponse, NextRequest } from 'next/server';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { eq, and, gte, lte, count } from 'drizzle-orm';
import { withAuth } from '@/lib/api';

/**
 * GET /api/export/estimate
 * Estimate the size of an export based on filters
 */
export const GET = withAuth(async (request: NextRequest, { userId }) => {
  const url = new URL(request.url);
  const scope = url.searchParams.get('scope') || 'all';
  const buildingId = url.searchParams.get('buildingId');
  const category = url.searchParams.get('category');
  const dateFrom = url.searchParams.get('dateFrom');
  const dateTo = url.searchParams.get('dateTo');

  // Build where conditions
  const conditions = [eq(items.userId, userId)];

  if (scope === 'building' && buildingId) {
    conditions.push(eq(items.currentBuildingId, buildingId));
  }

  if (scope === 'category' && category) {
    conditions.push(eq(items.category, category));
  }

  if (dateFrom) {
    conditions.push(gte(items.createdAt, new Date(dateFrom)));
  }

  if (dateTo) {
    // Add one day to include the end date fully
    const endDate = new Date(dateTo);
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
  // PDF: ~2KB per item (includes some image space)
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
