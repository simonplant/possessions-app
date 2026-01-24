import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const coverageGapService = factory.getCoverageGapService();

/**
 * GET /api/insurance/coverage-gap-report/recent
 * Get recently added high-value items without documentation
 * H3-001: Notification when new high-value item added without docs
 *
 * Query params:
 * - days: how far back to look (default: 7)
 * - threshold: minimum value to consider (default: 500)
 */
export const GET = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const days = searchParams.get('days');
  const threshold = searchParams.get('threshold');

  const gaps = await coverageGapService.getRecentHighValueItemsWithoutDocs(userId, {
    days: days ? parseInt(days, 10) : undefined,
    threshold: threshold ? parseFloat(threshold) : undefined,
  });

  return NextResponse.json({
    data: {
      items: gaps,
      count: gaps.length,
      hasNewGaps: gaps.length > 0,
    },
  });
});
